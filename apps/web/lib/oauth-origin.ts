/**
 * Resolves the public origin of the app for building OAuth redirect URIs.
 *
 * Prefers an explicit `NEXT_PUBLIC_APP_URL` (recommended in production so the
 * redirect URI exactly matches what's registered on the provider), and falls
 * back to the forwarded proxy headers / request URL for local development.
 */
export function getAppOrigin(request: Request): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL;

  if (explicit) {
    return explicit.replace(/\/+$/, "");
  }

  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? url.host;
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");

  return `${proto}://${host}`;
}
