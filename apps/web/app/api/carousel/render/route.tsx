import { parseCarousel } from "@muse/skills";
import { NextResponse } from "next/server";
import { requireAuth } from "../../../../lib/auth";
import { renderCarouselPngs } from "../../../../lib/carousel-render";
import { parseJsonBody, RequestBodyError } from "../../../../lib/request-body";
import { createZip } from "../../../../lib/zip";

// satori + resvg need Node APIs, and the image fetches go through the
// SSRF-guarded fetcher, which is Node-only.
export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BODY_BYTES = 64_000;

type RenderBody = { carousel?: unknown; slide?: unknown };

/**
 * POST /api/carousel/render
 *
 * Body: { carousel, slide? }. With `slide` (0-based) → that slide as a PNG;
 * without → every slide, zipped. The carousel is re-validated and clamped
 * here: it comes from the client, and the layouts only fit the sizes they
 * were built for.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    await requireAuth(request);
    const body = await parseJsonBody<RenderBody>(request, MAX_BODY_BYTES);
    const carousel = parseCarousel(body.carousel);

    if (!carousel) {
      return NextResponse.json({ error: "That isn't a carousel I can render." }, { status: 400 });
    }

    const single =
      typeof body.slide === "number" && Number.isInteger(body.slide) ? body.slide : null;
    if (single !== null && (single < 0 || single >= carousel.slides.length)) {
      return NextResponse.json({ error: "No such slide." }, { status: 400 });
    }

    const indices = single !== null ? [single] : carousel.slides.map((_, i) => i);
    const pngs = await renderCarouselPngs(carousel, indices);

    const fileName = (index: number) => `slide-${String(index + 1).padStart(2, "0")}.png`;

    if (single !== null) {
      return new Response(pngs[0] as unknown as BodyInit, {
        headers: {
          "content-type": "image/png",
          "content-disposition": `attachment; filename="${fileName(single)}"`,
          "cache-control": "no-store"
        }
      });
    }

    const zip = createZip(indices.map((index, i) => ({ name: fileName(index), data: pngs[i] })));
    // createZip allocates the archive exactly, so its buffer is the whole file.
    return new Response(zip.buffer as ArrayBuffer, {
      headers: {
        "content-type": "application/zip",
        "content-disposition": 'attachment; filename="carousel.zip"',
        "cache-control": "no-store"
      }
    });
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Response) {
      return error;
    }
    console.error("Carousel render failed:", error);
    return NextResponse.json({ error: "Couldn't render the carousel." }, { status: 500 });
  }
}
