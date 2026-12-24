import { imageInfo, safeFetch } from "@muse/skills";
import { NextResponse } from "next/server";
import { requireAuth } from "../../../../lib/auth";

export const runtime = "nodejs";

const MAX_IMAGE_BYTES = 8_000_000;

/**
 * The preview's canvas needs same-origin images. This guarded proxy keeps
 * source-page images out of the browser's CORS failure path and retains the
 * same SSRF and size limits used by the carousel renderer.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    await requireAuth(request);
    const url = new URL(request.url).searchParams.get("url");
    if (!url) return NextResponse.json({ error: "Missing image URL." }, { status: 400 });
    const res = await safeFetch(url, {
      maxBytes: MAX_IMAGE_BYTES,
      timeoutMs: 8000,
      headers: { accept: "image/png,image/jpeg;q=0.9" }
    });
    const info = res.status < 400 ? imageInfo(res.body) : null;
    if (!info || (info.format !== "png" && info.format !== "jpeg")) {
      return NextResponse.json({ error: "That image isn't a usable PNG or JPEG." }, { status: 422 });
    }
    const body = res.body.buffer.slice(
      res.body.byteOffset,
      res.body.byteOffset + res.body.byteLength
    ) as ArrayBuffer;
    return new Response(body, {
      headers: {
        "content-type": `image/${info.format}`,
        "cache-control": "private, max-age=300"
      }
    });
  } catch {
    return NextResponse.json({ error: "Couldn't load that image." }, { status: 422 });
  }
}
