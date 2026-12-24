/**
 * Fonts for the carousel PNG renderer.
 *
 * satori needs raw TTF/OTF bytes and can't fake a bold weight, and the only
 * font Next bundles for `next/og` is Geist Regular. Inter (the app's UI font,
 * and what the chat preview draws with) is fetched once per server instance
 * from Google Fonts, which serves TrueType to clients that don't advertise
 * WOFF2 support. If that fails the renderer falls back to Geist rather than
 * failing the download.
 */

type FontWeight = 400 | 700;

export type RendererFont = {
  name: string;
  data: ArrayBuffer;
  weight: FontWeight;
  style: "normal";
};

const WEIGHTS: FontWeight[] = [400, 700];

let cached: Promise<RendererFont[]> | null = null;

async function loadWeight(weight: FontWeight): Promise<RendererFont | null> {
  try {
    const css = await fetch(`https://fonts.googleapis.com/css2?family=Inter:wght@${weight}`, {
      signal: AbortSignal.timeout(5000)
    }).then((res) => (res.ok ? res.text() : ""));

    const url = css.match(/src:\s*url\(([^)]+)\)\s*format\(['"](?:truetype|opentype)['"]\)/)?.[1];
    if (!url) return null;

    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;

    return { name: "Inter", data: await res.arrayBuffer(), weight, style: "normal" };
  } catch {
    return null;
  }
}

export function loadCarouselFonts(): Promise<RendererFont[]> {
  if (!cached) {
    cached = Promise.all(WEIGHTS.map(loadWeight)).then((fonts) => {
      const loaded = fonts.filter((font): font is RendererFont => font !== null);
      // Don't pin a failure for the life of the instance — retry next request.
      if (loaded.length < WEIGHTS.length) cached = null;
      return loaded;
    });
  }
  return cached;
}
