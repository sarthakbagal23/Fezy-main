import { MOTION_THEME_PALETTES, type MotionTemplateId } from "@muse/shared";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const TEMPLATES = new Set<MotionTemplateId>(["reel", "pop", "cine", "lore"]);

function isTemplate(value: string): value is MotionTemplateId {
  return TEMPLATES.has(value as MotionTemplateId);
}

/** Avoid letting configuration close the inline script or HTML document. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * A live, interactive preview of the supplied template — not a second design
 * implementation. The exact film.js the MP4 renderer uses is loaded in the
 * frame, with a per-result config injected ahead of it.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ template: string }> }
): Promise<Response> {
  const { template } = await context.params;
  if (!isTemplate(template)) return new NextResponse("Not found", { status: 404 });

  const encoded = new URL(request.url).searchParams.get("config");
  let config: unknown = {};
  if (encoded) {
    try {
      config = JSON.parse(encoded);
    } catch {
      return new NextResponse("Invalid preview configuration", { status: 400 });
    }
  } else if (template === "lore") {
    // A bare /motion-preview/lore shows the shipped demo: the blocky town look.
    config = { theme: "town", opener: "In this town…" };
  }

  // The film module reads ?format=… from the page address and would fall back
  // to landscape. Everything here is vertical unless the link says otherwise,
  // and lore only has a vertical layout.
  const fmt = new URL(request.url).searchParams.get("format");
  const formatFix =
    fmt !== "9x16" && (template === "lore" || fmt !== "16x9")
      ? `<script>try { history.replaceState(null, "", location.pathname + "?format=9x16" + (location.search ? "&" + location.search.slice(1).replace(/(^|&)format=[^&]*/, "") : "")); } catch (e) { /* keep default */ }</script>\n`
      : "";

  // lore's 3D town theme imports three.js through an import map (kept local: no network at preview or render time).
  const importMap =
    template === "lore"
      ? `<script type="importmap">{"imports":{"three":"./vendor/three/three.module.js"}}</script>\n`
      : "";

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<base href="/motion-preview/${template}/">
<style>
${template !== "cine" ? `
@font-face { font-family: Display; src: url(/motion-preview/${template}/fonts/display.woff2) format('woff2'); font-weight: 100 900; }
@font-face { font-family: UI; src: url(/motion-preview/${template}/fonts/ui.woff2) format('woff2'); font-weight: 100 900; }
` : ""}${template === "cine" ? `@font-face { font-family: Serif; src: url(/motion-preview/cine/fonts/playfair-display-latin-700-normal.woff2) format('woff2'); font-weight: 100 900; }
@font-face { font-family: SerifItalic; src: url(/motion-preview/cine/fonts/playfair-display-latin-700-italic.woff2) format('woff2'); font-weight: 100 900; }
@font-face { font-family: SerifBlack; src: url(/motion-preview/cine/fonts/playfair-display-latin-900-normal.woff2) format('woff2'); font-weight: 100 900; }
@font-face { font-family: Script; src: url(/motion-preview/cine/fonts/caveat-latin-700-normal.woff2) format('woff2'); font-weight: 100 900; }
@font-face { font-family: Mono; src: url(/motion-preview/cine/fonts/dm-mono-latin-500-normal.woff2) format('woff2'); font-weight: 100 900; }` : ""}
html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; background: #111; }
body { display: grid; place-items: center; }
canvas { display: block; max-width: 100vw; max-height: 100vh; max-height: 100dvh; width: auto; height: auto; }
</style></head><body>
<canvas id="film"></canvas>
<script>window.THEMES = ${scriptJson(MOTION_THEME_PALETTES)}; window.CONFIG = ${scriptJson(config)};</script>
${formatFix}${importMap}<script type="module" src="/motion-preview/${template}/film.js"></script>
</body></html>`;

  return new NextResponse(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      // The result card owns the frame. Keep this intentionally narrower than
      // the app-wide DENY setting so the preview is usable but cannot be framed
      // by another origin.
      "x-frame-options": "SAMEORIGIN"
    }
  });
}
