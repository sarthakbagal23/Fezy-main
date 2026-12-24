import { isTurnstileEnabled } from "./turnstile-config";

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

type TurnstileResponse = {
  success?: unknown;
  action?: unknown;
  hostname?: unknown;
};

function expectedHostname(): string | null {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!appUrl) return null;

  try {
    return new URL(appUrl).hostname;
  } catch {
    return null;
  }
}

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * In local development the widget is solved on localhost, so the token's
 * hostname never matches the production app URL. Accept local hostnames there,
 * and only there.
 */
function isLocalDevHostname(hostname: unknown): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    typeof hostname === "string" &&
    LOCAL_HOSTNAMES.has(hostname)
  );
}

/**
 * Verifies a Turnstile token for endpoints implemented by Muse itself. Supabase
 * verifies the tokens supplied directly to its Auth methods independently.
 */
export async function verifyTurnstile(
  request: Request,
  token: unknown,
  expectedAction: string
): Promise<boolean> {
  if (!isTurnstileEnabled()) return true;

  const secret = process.env.TURNSTILE_SECRET_KEY;

  // Local development remains usable without a Cloudflare project. Production
  // deliberately fails closed: a missing secret must never silently disable
  // bot protection on account-creation endpoints.
  if (!secret) return process.env.NODE_ENV !== "production";
  if (typeof token !== "string" || token.length < 20 || token.length > 2048) return false;

  const form = new URLSearchParams({ secret, response: token });
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (ip) form.set("remoteip", ip);

  try {
    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      body: form,
      cache: "no-store",
      signal: AbortSignal.timeout(5_000)
    });
    if (!response.ok) return false;

    const result = (await response.json()) as TurnstileResponse;
    const hostname = expectedHostname();
    return (
      result.success === true &&
      result.action === expectedAction &&
      (hostname === null ||
        result.hostname === hostname ||
        isLocalDevHostname(result.hostname))
    );
  } catch (error) {
    console.error("Turnstile verification failed", error);
    return false;
  }
}
