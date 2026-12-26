import { CAROUSEL_SIZE, type Carousel } from "@muse/shared";
import { imageInfo, safeFetch } from "@muse/skills";
import { ImageResponse } from "next/og";
import { CarouselSlideView } from "../components/carousel/CarouselSlideView";
import { loadCarouselFonts } from "./carousel-fonts";

const MAX_IMAGE_BYTES = 8_000_000;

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

/** Renders the given slides (0-based) to PNG bytes. Shared by download and posting. */
export async function renderCarouselPngs(carousel: Carousel, indices: number[]): Promise<Uint8Array[]> {
  const [images, fonts] = await Promise.all([inlineImages(carousel, indices), loadCarouselFonts()]);
  const imageSrc = (url: string) => images.get(url) ?? null;

  return Promise.all(
    indices.map(async (index) => {
      const response = new ImageResponse(
        <CarouselSlideView carousel={carousel} imageSrc={imageSrc} index={index} />,
        { ...CAROUSEL_SIZE, ...(fonts.length > 0 ? { fonts } : {}) }
      );
      return new Uint8Array(await response.arrayBuffer());
    })
  );
}
