/**
 * Carousel Maker — the contract between the copy generator and the renderer.
 *
 * The skill only ever produces this JSON; it never lays anything out. The
 * renderer (the web app's slide templates) owns every pixel, which is why the
 * character limits below are hard: they are what the layouts were sized for.
 */

export type CarouselTemplateId = "bold-dark" | "clean-light" | "color-block";

export type CarouselSlide =
  | { type: "cover"; headline: string; body?: string; image: string | null }
  | { type: "statement"; headline: string; body?: string; image: string | null }
  | { type: "list"; headline: string; items: string[]; image: string | null }
  | { type: "stat"; value: string; label: string; image: string | null }
  | { type: "closing"; headline: string; cta: string; link?: string; image: string | null };

export type CarouselSlideType = CarouselSlide["type"];

export type Carousel = {
  template: CarouselTemplateId;
  theme: { accent_color: string };
  slides: CarouselSlide[];
  /** Suggested post caption — lives outside the slides, never rendered. */
  caption: string;
  /** URLs the facts came from (link mode). Empty in prompt mode. */
  sources: string[];
};

/**
 * What Fezy understood from a link, shown for a quick OK before generating —
 * cheaper to correct a fact here than on six rendered slides.
 */
export type CarouselBrief = {
  whatItIs: string;
  keyPoints: string[];
  facts: string[];
  images: { usable: number; skipped: number; skippedReasons: string[] };
  suggestedAngle: string;
};

/** Hard limits. Anything longer breaks a template, so the skill rewrites it. */
export const CAROUSEL_LIMITS = {
  minSlides: 3,
  maxSlides: 10,
  defaultSlides: 6,
  headline: 60,
  body: 140,
  listItems: 4,
  listItem: 40,
  statValue: 8,
  statLabel: 40,
  cta: 30,
  link: 200,
  caption: 600
} as const;

/** Square-ish 4:5 portrait — the tallest frame Instagram and LinkedIn both show uncropped. */
export const CAROUSEL_SIZE = { width: 1080, height: 1350 } as const;

export type CarouselTemplateMeta = {
  id: CarouselTemplateId;
  name: string;
  /** One line, shown to the model so it can pick by content. */
  description: string;
  /** Slide background. For color-block the accent *is* the background. */
  background: string;
  text: string;
  mutedText: string;
  defaultAccent: string;
};

export const CAROUSEL_TEMPLATES: CarouselTemplateMeta[] = [
  {
    id: "bold-dark",
    name: "Bold Dark",
    description: "high-contrast dark background, large type — events, launches, tech",
    background: "#0B0B10",
    text: "#FFFFFF",
    mutedText: "#A1A1AA",
    defaultAccent: "#7C5CFF"
  },
  {
    id: "clean-light",
    name: "Clean Light",
    description: "minimal light background, editorial feel — explainers, professional updates",
    background: "#FAFAF7",
    text: "#111111",
    mutedText: "#52525B",
    defaultAccent: "#2563EB"
  },
  {
    id: "color-block",
    name: "Color Block",
    description: "full-bleed brand color background, punchy — announcements, brand-forward posts",
    background: "#FF5A36",
    text: "#FFFFFF",
    mutedText: "#FFFFFFCC",
    defaultAccent: "#FF5A36"
  }
];

export const DEFAULT_CAROUSEL_TEMPLATE: CarouselTemplateId = "bold-dark";

export function getCarouselTemplate(id: string | undefined): CarouselTemplateMeta {
  return (
    CAROUSEL_TEMPLATES.find((template) => template.id === id) ??
    CAROUSEL_TEMPLATES.find((template) => template.id === DEFAULT_CAROUSEL_TEMPLATE)!
  );
}

/* ── Colour helpers — shared so the renderer and the validator agree ───── */

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

function channel(hex: string, offset: number): number {
  const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

/** WCAG contrast ratio between two #RRGGBB colours (1–21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Black or white, whichever reads better on `background`. */
export function textColorOn(background: string): string {
  return contrastRatio(background, "#FFFFFF") >= contrastRatio(background, "#111111")
    ? "#FFFFFF"
    : "#111111";
}
