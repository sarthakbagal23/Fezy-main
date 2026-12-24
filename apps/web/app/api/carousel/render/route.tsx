import { CAROUSEL_SIZE, type Carousel } from "@muse/shared";
import { imageInfo, parseCarousel, safeFetch } from "@muse/skills";
import { ImageResponse } from "next/og";
import { NextResponse } from "next/server";
import { CarouselSlideView } from "../../../../components/carousel/CarouselSlideView";
import { requireAuth } from "../../../../lib/auth";
import { loadCarouselFonts } from "../../../../lib/carousel-fonts";
import { parseJsonBody, RequestBodyError } from "../../../../lib/request-body";
import { createZip } from "../../../../lib/zip";

// satori + resvg need Node APIs, and the image fetches go through the
// SSRF-guarded fetcher, which is Node-only.
export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BODY_BYTES = 64_000;
const MAX_IMAGE_BYTES = 8_000_000;

type RenderBody = { carousel?: unknown; slide?: unknown };

/**
 * Fetches each slide image ourselves and hands satori a data URI.
 *
 * Never let satori fetch a URL: it would do so without our guards, and these
 * URLs come from scraped pages. Anything that fails, isn't a PNG/JPEG, or is
 * refused maps to null and that slide renders text-only — the same fallback
 * the skill uses when it finds no good image.
 */
async function inlineImages(carousel: Carousel, indices: number[]): Promise<Map<string, string | null>> {
  const urls = [
    ...new Set(indices.map((i) => carousel.slides[i].image).filter((u): u is string => Boolean(u)))
  ];
  const entries = await Promise.all(
    urls.map(async (url): Promise<[string, string | null]> => {
      try {
        const res = await safeFetch(url, {
          maxBytes: MAX_IMAGE_BYTES,
          timeoutMs: 8000,
          headers: { accept: "image/png,image/jpeg;q=0.9" }
        });
        const info = res.status < 400 ? imageInfo(res.body) : null;
        if (!info || (info.format !== "png" && info.format !== "jpeg")) return [url, null];
        return [url, `data:image/${info.format};base64,${res.body.toString("base64")}`];
      } catch {
        return [url, null];
      }
    })
  );
  return new Map(entries);
}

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
    const [images, fonts] = await Promise.all([inlineImages(carousel, indices), loadCarouselFonts()]);
    const imageSrc = (url: string) => images.get(url) ?? null;

    const pngs = await Promise.all(
      indices.map(async (index) => {
        const response = new ImageResponse(
          <CarouselSlideView carousel={carousel} imageSrc={imageSrc} index={index} />,
          { ...CAROUSEL_SIZE, ...(fonts.length > 0 ? { fonts } : {}) }
        );
        return new Uint8Array(await response.arrayBuffer());
      })
    );

    const fileName = (index: number) => `slide-${String(index + 1).padStart(2, "0")}.png`;

    if (single !== null) {
      return new Response(pngs[0], {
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
