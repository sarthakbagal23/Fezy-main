import { SITE_CSS, SITE_JS, SITE_VERSION } from "@muse/skills";

/**
 * The compiled React code behind generated sites, for previews. A published
 * site ships its own copy, so nothing online depends on this.
 */
const FILES: Record<string, { body: string; type: string }> = {
  "site.js": { body: SITE_JS, type: "text/javascript; charset=utf-8" },
  "site.css": { body: SITE_CSS, type: "text/css; charset=utf-8" }
};

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }): Promise<Response> {
  const { file } = await params;
  const found = Object.hasOwn(FILES, file) ? FILES[file] : undefined;
  if (!found) return new Response("Not found", { status: 404 });

  const etag = `"${SITE_VERSION}"`;
  const headers = { "cache-control": "public, max-age=0, must-revalidate", etag };
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(found.body, { headers: { ...headers, "content-type": found.type } });
}
