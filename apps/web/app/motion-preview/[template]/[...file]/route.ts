import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse } from "next/server";
import type { MotionTemplateId } from "@muse/shared";

export const runtime = "nodejs";

const FILES: Record<string, string> = {
  "film.js": "text/javascript; charset=utf-8",
  "lib/motion.js": "text/javascript; charset=utf-8",
  "lib/kit.js": "text/javascript; charset=utf-8",
  "beats.json": "application/json; charset=utf-8",
  "film.json": "application/json; charset=utf-8",
  "fonts/display.woff2": "font/woff2",
  "fonts/ui.woff2": "font/woff2",
  "fonts/caveat-latin-700-normal.woff2": "font/woff2",
  "fonts/dm-mono-latin-500-normal.woff2": "font/woff2",
  "fonts/playfair-display-latin-700-italic.woff2": "font/woff2",
  "fonts/playfair-display-latin-700-normal.woff2": "font/woff2",
  "fonts/playfair-display-latin-900-normal.woff2": "font/woff2",
  "audio/mix.wav": "audio/wav",
  "audio/music.wav": "audio/wav",
  "audio/sfx.wav": "audio/wav",
  // three.js powers the 3D town look (same MIT-licensed build as the Roblox-style reels)
  "vendor/three/three.module.js": "text/javascript; charset=utf-8",
  "vendor/three/addons/environments/RoomEnvironment.js": "text/javascript; charset=utf-8"
};

const TEMPLATE_ROOT: Record<MotionTemplateId, string[]> = {
  reel: ["reel"],
  pop: ["pop"],
  cine: ["cine", "cine"],
  lore: ["lore"]
};

// lore's film.js is an engine that imports one module per theme
// (themes/<name>.js) plus the shared theme kit (themes/_kit.js). Allow only
// that single folder and only .js files, and only for the lore template.
const LORE_THEME_MODULE = /^themes\/[A-Za-z0-9_-]+\.js$/;
const SAFE_SEGMENT = /^[A-Za-z0-9._-]+$/;

function safeTemplate(value: string): value is MotionTemplateId {
  return value === "reel" || value === "pop" || value === "cine" || value === "lore";
}

function contentTypeFor(template: MotionTemplateId, relative: string): string | null {
  const listed = FILES[relative];
  if (listed) return listed;
  if (template === "lore" && LORE_THEME_MODULE.test(relative)) return "text/javascript; charset=utf-8";
  return null;
}

/** Serves only the renderer files needed by the live preview; never arbitrary paths. */
export async function GET(
  _request: Request,
  context: { params: Promise<{ template: string; file: string[] }> }
): Promise<Response> {
  const { template, file } = await context.params;
  if (!safeTemplate(template)) return new NextResponse("Not found", { status: 404 });
  const relative = file.join("/");
  const contentType = contentTypeFor(template, relative);
  const safePath =
    file.length > 0 && file.every((part) => SAFE_SEGMENT.test(part) && part !== "." && part !== "..");
  if (!contentType || !safePath) return new NextResponse("Not found", { status: 404 });

  try {
    const body = await readFile(join(process.cwd(), ...TEMPLATE_ROOT[template], ...file));
    return new Response(body, {
      headers: { "content-type": contentType, "cache-control": "public, max-age=300" }
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
