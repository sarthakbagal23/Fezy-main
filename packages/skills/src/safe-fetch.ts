import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";

/**
 * Fetching URLs that came from a user, or from a page a user pointed us at.
 *
 * Anything here runs on our servers, so a URL is untrusted input: a link to
 * http://169.254.169.254/ or a page whose og:image points at an internal
 * service must not turn the renderer into a proxy. Guards:
 *
 *   - http(s) only, default ports only, no embedded credentials
 *   - every resolved address must be public — checked inside the socket's own
 *     DNS lookup, so the address we vet is the address we connect to (no
 *     rebinding window between a check and a second resolution)
 *   - redirects are followed by hand and every hop is re-vetted
 *   - hard caps on time and bytes
 */

export class SafeFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SafeFetchError";
  }
}

export type SafeFetchOptions = {
  /** Body cap. Beyond it the request fails — or, with `truncate`, stops early. */
  maxBytes: number;
  truncate?: boolean;
  timeoutMs?: number;
  maxRedirects?: number;
  headers?: Record<string, string>;
};

export type SafeFetchResponse = {
  /** The URL that actually answered, after redirects. */
  url: string;
  status: number;
  contentType: string;
  body: Buffer;
  truncated: boolean;
};

const USER_AGENT = "Mozilla/5.0 (compatible; FezyCarousel/1.0; +https://usemuse.dev)";

/* ── Address vetting ────────────────────────────────────────────────────── */

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

function inV4Range(ip: string, base: string, bits: number): boolean {
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

const BLOCKED_V4: [string, number][] = [
  ["0.0.0.0", 8], // "this" network
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, incl. cloud metadata
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // documentation
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation
  ["203.0.113.0", 24], // documentation
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4] // reserved + broadcast
];

/** Expands an IPv6 address to eight 16-bit groups. */
function ipv6Groups(ip: string): number[] | null {
  let address = ip.toLowerCase().split("%")[0];

  // A trailing dotted quad (::ffff:1.2.3.4) becomes two hex groups.
  const dotted = address.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    if (net.isIPv4(dotted[1]) === false) return null;
    const n = ipv4ToInt(dotted[1]);
    address = address.slice(0, -dotted[1].length) + `${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`;
  }

  const [head, tail] = address.split("::");
  const headGroups = head ? head.split(":") : [];
  const tailGroups = tail !== undefined && tail ? tail.split(":") : [];
  const fill = address.includes("::") ? 8 - headGroups.length - tailGroups.length : 0;
  const groups = [...headGroups, ...Array(Math.max(0, fill)).fill("0"), ...tailGroups].map((g) =>
    parseInt(g, 16)
  );

  return groups.length === 8 && groups.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff)
    ? groups
    : null;
}

function embeddedV4(groups: number[]): string {
  return [groups[6] >> 8, groups[6] & 0xff, groups[7] >> 8, groups[7] & 0xff].join(".");
}

/** True only for globally routable unicast addresses. Unknown shapes are rejected. */
export function isPublicAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    return !BLOCKED_V4.some(([base, bits]) => inV4Range(ip, base, bits));
  }

  if (!net.isIPv6(ip)) return false;

  const g = ipv6Groups(ip);
  if (!g) return false;

  const allZeroUntil = (n: number) => g.slice(0, n).every((x) => x === 0);

  // ::, ::1
  if (allZeroUntil(7) && (g[7] === 0 || g[7] === 1)) return false;
  // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible (::a.b.c.d) — judge the v4 inside.
  if (allZeroUntil(5) && (g[5] === 0xffff || g[5] === 0)) return isPublicAddress(embeddedV4(g));
  // NAT64 well-known prefix 64:ff9b::/96 — same.
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) {
    return isPublicAddress(embeddedV4(g));
  }
  // 6to4 2002::/16 embeds a v4 address in groups 1–2.
  if (g[0] === 0x2002) {
    return isPublicAddress([g[1] >> 8, g[1] & 0xff, g[2] >> 8, g[2] & 0xff].join("."));
  }
  if ((g[0] & 0xfe00) === 0xfc00) return false; // unique local fc00::/7
  if ((g[0] & 0xffc0) === 0xfe80) return false; // link-local fe80::/10
  if ((g[0] & 0xff00) === 0xff00) return false; // multicast ff00::/8
  if (g[0] === 0x2001 && g[1] === 0x0db8) return false; // documentation

  return true;
}

/**
 * Validates a URL's shape before any network access. Returns the parsed URL or
 * throws a SafeFetchError worded for the end user.
 */
export function assertFetchableUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SafeFetchError("That doesn't look like a valid link.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SafeFetchError("Only http and https links can be read.");
  }
  if (url.username || url.password) {
    throw new SafeFetchError("Links with embedded credentials aren't allowed.");
  }
  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new SafeFetchError("Links on non-standard ports aren't allowed.");
  }

  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) && !isPublicAddress(host)) {
    throw new SafeFetchError("That link points at a private network address.");
  }
  if (/^(localhost|.*\.localhost|.*\.local|.*\.internal)$/i.test(host)) {
    throw new SafeFetchError("That link points at a private network address.");
  }

  return url;
}

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | LookupAddress[],
  family?: number
) => void;

/** The socket's own resolver: vets every answer before the connect happens. */
function guardedLookup(
  hostname: string,
  options: { all?: boolean },
  callback: LookupCallback
): void {
  dnsLookup(hostname, { all: true }, (error, addresses) => {
    if (error) return callback(error, []);
    if (addresses.length === 0 || addresses.some((a) => !isPublicAddress(a.address))) {
      return callback(
        Object.assign(new SafeFetchError("That link points at a private network address."), {
          code: "EBLOCKED"
        }),
        []
      );
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}

/* ── Fetch ──────────────────────────────────────────────────────────────── */

function requestOnce(
  url: URL,
  options: SafeFetchOptions,
  deadline: number
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer; truncated: boolean }> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const remaining = Math.max(1, deadline - Date.now());

    const req = client.request(
      url,
      {
        method: "GET",
        headers: {
          "user-agent": USER_AGENT,
          "accept-encoding": "gzip, deflate, br",
          ...options.headers
        },
        lookup: guardedLookup as unknown as typeof dnsLookup,
        timeout: remaining
      },
      (res) => {
        const status = res.statusCode ?? 0;

        // Redirects carry no body we care about.
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, headers: res.headers, body: Buffer.alloc(0), truncated: false });
        }

        const encoding = String(res.headers["content-encoding"] ?? "").toLowerCase();
        const stream =
          encoding === "gzip" || encoding === "x-gzip"
            ? res.pipe(zlib.createGunzip())
            : encoding === "deflate"
              ? res.pipe(zlib.createInflate())
              : encoding === "br"
                ? res.pipe(zlib.createBrotliDecompress())
                : res;

        const chunks: Buffer[] = [];
        let total = 0;
        let settled = false;

        const finish = (truncated: boolean) => {
          if (settled) return;
          settled = true;
          resolve({ status, headers: res.headers, body: Buffer.concat(chunks), truncated });
        };

        stream.on("data", (chunk: Buffer) => {
          if (settled) return;
          if (total + chunk.length > options.maxBytes) {
            if (options.truncate) {
              chunks.push(chunk.subarray(0, options.maxBytes - total));
              total = options.maxBytes;
              finish(true);
            } else {
              settled = true;
              reject(new SafeFetchError("That page is too large to read."));
            }
            req.destroy();
            return;
          }
          chunks.push(chunk);
          total += chunk.length;
        });
        stream.on("end", () => finish(false));
        stream.on("error", (error) => {
          if (!settled) {
            settled = true;
            reject(error);
          }
        });
      }
    );

    // `timeout` above only catches an idle socket; a slow drip needs a wall clock.
    const timer = setTimeout(
      () => req.destroy(new SafeFetchError("The page took too long to respond.")),
      remaining
    );
    req.on("close", () => clearTimeout(timer));
    req.on("timeout", () => req.destroy(new SafeFetchError("The page took too long to respond.")));
    req.on("error", reject);
    req.end();
  });
}

export async function safeFetch(raw: string, options: SafeFetchOptions): Promise<SafeFetchResponse> {
  const deadline = Date.now() + (options.timeoutMs ?? 8000);
  const maxRedirects = options.maxRedirects ?? 4;
  let url = assertFetchableUrl(raw);

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const res = await requestOnce(url, options, deadline);

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.location;
      if (!location) throw new SafeFetchError(`The page redirected nowhere (${res.status}).`);
      url = assertFetchableUrl(new URL(location, url).toString());
      continue;
    }

    return {
      url: url.toString(),
      status: res.status,
      contentType: String(res.headers["content-type"] ?? "").toLowerCase(),
      body: res.body,
      truncated: res.truncated
    };
  }

  throw new SafeFetchError("The page redirected too many times.");
}
