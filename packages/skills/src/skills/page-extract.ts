/**
 * fetch_page — turns a URL into the only facts Carousel Maker may use.
 *
 * Deliberately a plain extractor, not a browser: it reads the server-rendered
 * HTML. A page that renders everything client-side comes back thin, and the
 * skill says so rather than filling the gaps from the model's memory.
 */

import { safeFetch, SafeFetchError } from "../safe-fetch.js";

export type ImageCandidate = {
  url: string;
  source: "og" | "twitter" | "page";
  alt?: string;
  /** From og:image:width/height or the <img> attributes, when declared. */
  declaredWidth?: number;
  declaredHeight?: number;
};

export type UsableImage = {
  url: string;
  width: number;
  height: number;
  source: ImageCandidate["source"];
  alt?: string;
};

/** A compact raster mark suitable for the templates' logo slot. */
export type UsableLogo = {
  url: string;
  width: number;
  height: number;
  alt?: string;
};

export type SkippedImage = { url: string; reason: string };

export type ExtractedPage = {
  title: string;
  description: string;
  siteName: string;
  headings: string[];
  /** Readable body text, whitespace-collapsed and capped. */
  text: string;
  /** #RRGGBB values the page declares for itself (theme-color and kin). */
  brandColors: string[];
  imageCandidates: ImageCandidate[];
  /** Candidate favicon/wordmark URLs. Kept separate so carousel art never picks one. */
  logoCandidates: ImageCandidate[];
};

export type FetchedPage = ExtractedPage & {
  url: string;
  images: UsableImage[];
  skippedImages: SkippedImage[];
  logos: UsableLogo[];
  skippedLogos: SkippedImage[];
};

const MAX_HTML_BYTES = 2_000_000;
// ~1.5k tokens. Groq on-demand tiers cap tokens per minute, and a generation
// plus its repair round each resend the page.
const MAX_TEXT_CHARS = 6_000;
const MAX_CANDIDATES = 20;
/** Images actually downloaded (partially) to measure. Keeps a link to ~1s of probes. */
const MAX_PROBES = 8;
const PROBE_BYTES = 64 * 1024;
/** Shortest side below this looks soft on a 1080px slide. */
export const MIN_IMAGE_SIDE = 800;
/** Under this much readable text a page says too little to work from alone. */
export const THIN_PAGE_CHARS = 200;

/* ── HTML helpers ───────────────────────────────────────────────────────── */

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  middot: "·",
  copy: "©",
  reg: "®",
  trade: "™"
};

export function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === "#") {
      const code =
        entity[1] === "x" || entity[1] === "X"
          ? parseInt(entity.slice(2), 16)
          : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000
        ? String.fromCodePoint(code)
        : match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function collapse(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function stripTags(html: string): string {
  return collapse(decodeEntities(html.replace(/<[^>]*>/g, " ")));
}

function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(tag))) {
    attrs[match[1].toLowerCase()] = decodeEntities(match[3] ?? match[4] ?? match[5] ?? "");
  }
  return attrs;
}

function absolutize(raw: string | undefined, base: string): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim(), base);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function normalizeHex(value: string | undefined): string | null {
  const v = (value ?? "").trim();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(v)) {
    return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`.toUpperCase();
  }
  return null;
}

function positiveInt(value: string | undefined): number | undefined {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/** The widest entry of a srcset, if it declares widths. */
function largestFromSrcset(srcset: string | undefined): string | undefined {
  if (!srcset) return undefined;
  let best: { url: string; w: number } | undefined;
  for (const part of srcset.split(",")) {
    const [url, descriptor] = part.trim().split(/\s+/);
    const w = descriptor?.endsWith("w") ? Number.parseInt(descriptor, 10) : 0;
    if (url && (!best || w > best.w)) best = { url, w };
  }
  return best?.url;
}

/**
 * Pure extraction from HTML. Exported for tests — no network involved.
 */
export function extractPage(html: string, baseUrl: string): ExtractedPage {
  const meta: Record<string, string> = {};
  for (const tag of html.match(/<meta\s[^>]*>/gi) ?? []) {
    const attrs = parseAttributes(tag);
    const key = (attrs.property ?? attrs.name ?? "").toLowerCase();
    // First wins: pages often repeat og:image, and the first is the primary.
    if (key && attrs.content !== undefined && meta[key] === undefined) meta[key] = attrs.content;
  }

  const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const title = collapse(meta["og:title"] ?? (titleTag ? stripTags(titleTag) : ""));
  const description = collapse(meta["og:description"] ?? meta.description ?? "");
  const siteName = collapse(meta["og:site_name"] ?? "");

  // Everything that's code or chrome rather than content.
  const body = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|iframe|nav)\b[\s\S]*?<\/\1>/gi, " ");

  const headings = [...body.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)]
    .map((m) => stripTags(m[1]))
    .filter((h) => h.length > 1 && h.length < 160)
    .slice(0, 20);

  const text = collapse(
    decodeEntities(
      body
        .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/section|\/article|\/tr)\b[^>]*>/gi, "\n")
        .replace(/<[^>]*>/g, " ")
    )
  ).slice(0, MAX_TEXT_CHARS);

  const brandColors = [
    meta["theme-color"],
    meta["msapplication-tilecolor"],
    meta["msapplication-navbutton-color"]
  ]
    .map(normalizeHex)
    .filter((c): c is string => Boolean(c))
    .filter((c, i, all) => all.indexOf(c) === i);

  const candidates: ImageCandidate[] = [];
  const seen = new Set<string>();
  const add = (candidate: ImageCandidate | null) => {
    if (!candidate || seen.has(candidate.url) || candidates.length >= MAX_CANDIDATES) return;
    seen.add(candidate.url);
    candidates.push(candidate);
  };

  const og = absolutize(meta["og:image:secure_url"] ?? meta["og:image"], baseUrl);
  if (og) {
    add({
      url: og,
      source: "og",
      alt: meta["og:image:alt"],
      declaredWidth: positiveInt(meta["og:image:width"]),
      declaredHeight: positiveInt(meta["og:image:height"])
    });
  }

  const twitter = absolutize(meta["twitter:image"] ?? meta["twitter:image:src"], baseUrl);
  if (twitter) add({ url: twitter, source: "twitter", alt: meta["twitter:image:alt"] });

  for (const tag of body.match(/<img\s[^>]*>/gi) ?? []) {
    const attrs = parseAttributes(tag);
    const src = absolutize(
      largestFromSrcset(attrs.srcset ?? attrs["data-srcset"]) ?? attrs["data-src"] ?? attrs.src,
      baseUrl
    );
    if (!src) continue;
    add({
      url: src,
      source: "page",
      alt: attrs.alt ? collapse(attrs.alt) : undefined,
      declaredWidth: positiveInt(attrs.width),
      declaredHeight: positiveInt(attrs.height)
    });
  }

  const logoCandidates: ImageCandidate[] = [];
  const seenLogos = new Set<string>();
  const addLogo = (raw: string | undefined, alt?: string) => {
    const url = absolutize(raw, baseUrl);
    if (!url || seenLogos.has(url) || logoCandidates.length >= 8) return;
    seenLogos.add(url);
    logoCandidates.push({ url, source: "page", ...(alt ? { alt: collapse(alt) } : {}) });
  };

  // Favicon and app-icon links are normally the closest thing a plain HTML
  // fetch gets to a canonical logo. SVG/ICO candidates are screened below.
  for (const tag of html.match(/<link\s[^>]*>/gi) ?? []) {
    const attrs = parseAttributes(tag);
    const rel = (attrs.rel ?? "").toLowerCase();
    if (/\b(icon|logo)\b/.test(rel) && !/mask-icon/.test(rel)) addLogo(attrs.href);
  }
  for (const tag of body.match(/<img\s[^>]*>/gi) ?? []) {
    const attrs = parseAttributes(tag);
    const marker = [attrs.src, attrs.alt, attrs.class, attrs.id].filter(Boolean).join(" ");
    if (/\blogo\b/i.test(marker)) addLogo(attrs["data-src"] ?? attrs.src, attrs.alt);
  }

  return { title, description, siteName, headings, text, brandColors, imageCandidates: candidates, logoCandidates };
}

/* ── Image screening ────────────────────────────────────────────────────── */

// Bounded by path separators so "silicon-valley.jpg" isn't an icon.
const ICON_PATTERN =
  /(^|[/_.-])(favicons?|sprites?|icons?|logos?|avatars?|badges?|emojis?|gravatar|spinner|loader|placeholder|blank|spacer)([/_.-]|$)/i;
const TRACKER_PATTERN =
  /((^|[/_.-])(pixel|tracking|beacon|1x1)([/_.-]|$)|facebook\.com\/tr|google-analytics|doubleclick|\/ads?\/)/i;
const COOKIE_PATTERN = /(^|[/_.-])(cookies?|consent|gdpr)([/_.-]|$)/i;

/**
 * Rejects what's obviously unusable from the URL and declared size alone, so
 * we don't download it to find out. Returns the reason, or null to keep it.
 */
export function screenCandidate(candidate: ImageCandidate): string | null {
  const path = (() => {
    try {
      return new URL(candidate.url).pathname + new URL(candidate.url).search;
    } catch {
      return candidate.url;
    }
  })();

  if (/\.svg(\?|$)/i.test(path)) return "icon or vector graphic";
  if (TRACKER_PATTERN.test(candidate.url)) return "tracking pixel";
  if (COOKIE_PATTERN.test(path) || /\b(cookies?|consent|gdpr)\b/i.test(candidate.alt ?? "")) {
    return "cookie banner";
  }
  if (ICON_PATTERN.test(path)) return "icon or logo";

  const { declaredWidth: w, declaredHeight: h } = candidate;
  if (w && h && Math.min(w, h) < MIN_IMAGE_SIDE) return `too small (${w}×${h})`;
  if ((w && w < MIN_IMAGE_SIDE && !h) || (h && h < MIN_IMAGE_SIDE && !w)) return "too small";

  return null;
}

export type ImageInfo = { format: "png" | "jpeg" | "gif" | "webp"; width: number; height: number };

/**
 * Reads pixel dimensions from an image's first bytes. Only formats the PNG
 * renderer can draw (PNG, JPEG) count as usable; the rest are identified so
 * the skip reason is accurate.
 */
export function imageInfo(buf: Buffer): ImageInfo | null {
  if (buf.length >= 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return { format: "png", width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }

  if (buf.length >= 10 && buf.toString("ascii", 0, 3) === "GIF") {
    return { format: "gif", width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  }

  if (buf.length >= 30 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8X") {
      return { format: "webp", width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    }
    if (chunk === "VP8 ") {
      return { format: "webp", width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    }
    if (chunk === "VP8L") {
      const bits = buf.readUInt32LE(21);
      return { format: "webp", width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    return null;
  }

  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    // Walk the JPEG segments to the first start-of-frame marker.
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buf[offset + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      const length = buf.readUInt16BE(offset + 2);
      const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (isSof) {
        return { format: "jpeg", height: buf.readUInt16BE(offset + 5), width: buf.readUInt16BE(offset + 7) };
      }
      offset += 2 + length;
    }
    return null;
  }

  return null;
}

async function probe(candidate: ImageCandidate): Promise<UsableImage | SkippedImage> {
  try {
    const res = await safeFetch(candidate.url, {
      maxBytes: PROBE_BYTES,
      truncate: true,
      timeoutMs: 4000,
      headers: { range: `bytes=0-${PROBE_BYTES - 1}`, "accept-encoding": "identity" }
    });
    if (res.status >= 400) return { url: candidate.url, reason: "couldn't load" };

    const info = imageInfo(res.body);
    if (!info) return { url: candidate.url, reason: "unreadable image" };
    if (info.format !== "png" && info.format !== "jpeg") {
      return { url: candidate.url, reason: `unsupported format (${info.format})` };
    }
    if (Math.min(info.width, info.height) < MIN_IMAGE_SIDE) {
      return { url: candidate.url, reason: `too small (${info.width}×${info.height})` };
    }

    return {
      url: candidate.url,
      width: info.width,
      height: info.height,
      source: candidate.source,
      ...(candidate.alt ? { alt: candidate.alt } : {})
    };
  } catch {
    return { url: candidate.url, reason: "couldn't load" };
  }
}

/** Screens and measures candidates; the og/twitter images go first. */
export async function selectImages(
  candidates: ImageCandidate[]
): Promise<{ images: UsableImage[]; skipped: SkippedImage[] }> {
  const skipped: SkippedImage[] = [];
  const toProbe: ImageCandidate[] = [];

  for (const candidate of candidates) {
    const reason = screenCandidate(candidate);
    if (reason) skipped.push({ url: candidate.url, reason });
    else if (toProbe.length < MAX_PROBES) toProbe.push(candidate);
  }

  const results = await Promise.all(toProbe.map(probe));
  const images = results.filter((r): r is UsableImage => "width" in r);
  skipped.push(...results.filter((r): r is SkippedImage => "reason" in r));

  return { images, skipped };
}

/**
 * Logo files may be far smaller than hero art, but still need to be a usable
 * PNG/JPEG and broadly square. The templates crop a centered mark, so wide
 * banners make poor substitutes for a logo.
 */
async function probeLogo(candidate: ImageCandidate): Promise<UsableLogo | SkippedImage> {
  try {
    const res = await safeFetch(candidate.url, {
      maxBytes: PROBE_BYTES,
      truncate: true,
      timeoutMs: 4000,
      headers: { range: `bytes=0-${PROBE_BYTES - 1}`, "accept-encoding": "identity" }
    });
    if (res.status >= 400) return { url: candidate.url, reason: "couldn't load" };
    const info = imageInfo(res.body);
    if (!info || (info.format !== "png" && info.format !== "jpeg")) {
      return { url: candidate.url, reason: "not a PNG or JPEG logo" };
    }
    if (Math.min(info.width, info.height) < 32) return { url: candidate.url, reason: "too small" };
    if (Math.max(info.width, info.height) / Math.min(info.width, info.height) > 2.5) {
      return { url: candidate.url, reason: "not a compact mark" };
    }
    return { url: candidate.url, width: info.width, height: info.height, ...(candidate.alt ? { alt: candidate.alt } : {}) };
  } catch {
    return { url: candidate.url, reason: "couldn't load" };
  }
}

export async function selectLogos(
  candidates: ImageCandidate[]
): Promise<{ logos: UsableLogo[]; skipped: SkippedImage[] }> {
  const results = await Promise.all(candidates.slice(0, 4).map(probeLogo));
  return {
    logos: results.filter((r): r is UsableLogo => "width" in r),
    skipped: results.filter((r): r is SkippedImage => "reason" in r)
  };
}

/** The tool: fetch, extract, measure images. Throws a user-worded error on failure. */
export async function fetchPage(url: string): Promise<FetchedPage> {
  let res;
  try {
    res = await safeFetch(url, {
      maxBytes: MAX_HTML_BYTES,
      truncate: true,
      timeoutMs: 10_000,
      headers: { accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5" }
    });
  } catch (error) {
    if (error instanceof SafeFetchError) throw error;
    throw new SafeFetchError("I couldn't reach that page.");
  }

  if (res.status >= 400) {
    throw new SafeFetchError(`That page answered with an error (${res.status}).`);
  }
  if (res.contentType && !/html|xml|text\/plain/.test(res.contentType)) {
    throw new SafeFetchError("That link isn't a web page I can read.");
  }

  const extracted = extractPage(res.body.toString("utf8"), res.url);
  const [{ images, skipped }, { logos, skipped: skippedLogos }] = await Promise.all([
    selectImages(extracted.imageCandidates),
    selectLogos(extracted.logoCandidates)
  ]);

  return { ...extracted, url: res.url, images, skippedImages: skipped, logos, skippedLogos };
}

/** "https://www.moonlight-bakery.co" → "Moonlight Bakery" */
export function nameFromUrl(url: string): string {
  try {
    const { hostname } = new URL(url);
    if (hostname === "localhost" || /^[\d.]+$|^\[/.test(hostname)) return "";
    const labels = hostname.replace(/^www\./, "").split(".");
    return labels[0]
      .split(/[-_]+/)
      .filter(Boolean)
      .map((word) => word[0].toUpperCase() + word.slice(1))
      .join(" ");
  } catch {
    return "";
  }
}

/**
 * The page behind a link, or the best stand-in when it can't be read (down,
 * private, or drawn entirely in JavaScript). Content skills never stop to ask
 * for the details: they work from the address and the user's words, and `note`
 * tells the user that is what happened.
 */
export async function readPageOrGuess(url: string): Promise<{ page: FetchedPage; note: string | null }> {
  let reason = "I couldn't reach that page";
  try {
    const page = await fetchPage(url);
    if ([page.title, page.description, page.text].join(" ").trim().length >= THIN_PAGE_CHARS) return { page, note: null };
    return {
      page: { ...page, title: page.title || nameFromUrl(url) },
      note: "I could only read a little of that page, so I filled in the rest. Tell me what to correct."
    };
  } catch (error) {
    if (error instanceof SafeFetchError) reason = error.message.replace(/[.\s]+$/, "");
  }
  const name = nameFromUrl(url);
  return {
    page: {
      url,
      title: name,
      description: "",
      siteName: name,
      headings: [],
      text: "",
      brandColors: [],
      imageCandidates: [],
      logoCandidates: [],
      images: [],
      skippedImages: [],
      logos: [],
      skippedLogos: []
    },
    note: `${reason}, so I worked from the link and what you told me. Tell me what to correct.`
  };
}
