import type { CSSProperties } from "react";
import {
  CAROUSEL_SIZE,
  getCarouselTemplate,
  textColorOn,
  type Carousel,
  type CarouselSlide
} from "@muse/shared";

/**
 * One carousel slide at full 1080×1350.
 *
 * This is the renderer. The same element tree is drawn twice: in the chat
 * (as DOM, scaled down) and by `/api/carousel/render` (through satori, as a
 * PNG). That's why it's written to satori's subset — inline styles only,
 * flexbox only, `display: flex` on anything with more than one child, no
 * hooks — so the preview and the download can't drift apart.
 *
 * Layout is fixed per slide type; the copy limits in CAROUSEL_LIMITS are what
 * these sizes were tuned for.
 */

const PAD = 96;
const CONTENT_WIDTH = CAROUSEL_SIZE.width - PAD * 2;
const IMAGE_BAND_HEIGHT = { cover: 600, other: 500 };
/** Long copy gets the room: past this many characters the image band shrinks. */
const LONG_COPY = { cover: 110, other: 160 };
const IMAGE_BAND_HEIGHT_LONG = { cover: 440, other: 380 };
/** Type shrinks by this much when an image band takes the top of the slide. */
const COMPACT = 0.72;

type Palette = {
  background: string;
  text: string;
  muted: string;
  accent: string;
  /** Text drawn on an accent-coloured fill (CTA pill, list numbers). */
  onAccent: string;
  /** Fill behind accented elements; equals accent except on color-block. */
  accentFill: string;
  rule: string;
};

function rgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export function paletteFor(carousel: Pick<Carousel, "template" | "theme">): Palette {
  const template = getCarouselTemplate(carousel.template);
  const accent = carousel.theme.accent_color;

  if (template.id === "color-block") {
    // The accent is the page; text and the "accent" elements invert against it.
    const text = textColorOn(accent);
    return {
      background: accent,
      text,
      muted: rgba(text, 0.78),
      accent: text,
      onAccent: accent,
      accentFill: text,
      rule: rgba(text, 0.35)
    };
  }

  return {
    background: template.background,
    text: template.text,
    muted: template.mutedText,
    accent,
    onAccent: textColorOn(accent),
    accentFill: accent,
    rule: rgba(template.text, 0.14)
  };
}

/**
 * Big numbers shrink with length so an 8-character value still fits the
 * width. 0.8em is a generous advance for figures, symbols and capitals in
 * Inter Bold, so "$100,000" or "SOLD OUT" lands inside the margins.
 */
function statSize(value: string): number {
  return Math.min(340, Math.floor(CONTENT_WIDTH / (Math.max(value.length, 1) * 0.8)));
}

function Image({ src, height }: { src: string; height: number }): JSX.Element {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt=""
      height={height}
      referrerPolicy="no-referrer"
      src={src}
      style={{ width: CAROUSEL_SIZE.width, height, objectFit: "cover", flexShrink: 0 }}
      width={CAROUSEL_SIZE.width}
    />
  );
}

function Footer({
  index,
  total,
  palette,
  showSwipe
}: {
  index: number;
  total: number;
  palette: Palette;
  showSwipe: boolean;
}): JSX.Element {
  return (
    <div
      style={{
        display: "flex",
        flexShrink: 0,
        alignItems: "center",
        justifyContent: "space-between",
        paddingTop: 36,
        borderTop: `2px solid ${palette.rule}`,
        fontSize: 28,
        color: palette.muted,
        letterSpacing: 1
      }}
    >
      {/* One string child: satori lays out adjacent text nodes as separate flex items. */}
      <div style={{ display: "flex" }}>
        {`${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`}
      </div>
      {showSwipe ? (
        <div style={{ display: "flex", color: palette.accent, fontWeight: 700 }}>Swipe →</div>
      ) : (
        <div style={{ display: "flex" }} />
      )}
    </div>
  );
}

function Body({ slide, palette, compact }: { slide: CarouselSlide; palette: Palette; compact: boolean }): JSX.Element {
  const headline = (size: number): CSSProperties => ({
    display: "flex",
    fontSize: compact ? Math.round(size * COMPACT) : size,
    fontWeight: 700,
    lineHeight: 1.04,
    letterSpacing: -2,
    color: palette.text,
    textWrap: "balance"
  });
  const body: CSSProperties = {
    display: "flex",
    fontSize: compact ? 32 : 40,
    lineHeight: 1.35,
    color: palette.muted,
    marginTop: 36
  };

  switch (slide.type) {
    case "cover":
      return (
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", width: 120, height: 12, background: palette.accentFill, marginBottom: 48 }} />
          <div style={headline(104)}>{slide.headline}</div>
          {slide.body ? <div style={body}>{slide.body}</div> : null}
        </div>
      );

    case "statement":
      return (
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={headline(88)}>{slide.headline}</div>
          {slide.body ? <div style={body}>{slide.body}</div> : null}
        </div>
      );

    case "list":
      return (
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={headline(76)}>{slide.headline}</div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: compact ? 36 : 56 }}>
            {slide.items.map((item, i) => (
              <div
                key={i}
                style={{ display: "flex", alignItems: "center", marginTop: i === 0 ? 0 : compact ? 20 : 32 }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: compact ? 56 : 68,
                    height: compact ? 56 : 68,
                    borderRadius: 999,
                    background: palette.accentFill,
                    color: palette.onAccent,
                    fontSize: compact ? 26 : 30,
                    fontWeight: 700,
                    flexShrink: 0,
                    marginRight: 32
                  }}
                >
                  {i + 1}
                </div>
                <div style={{ display: "flex", fontSize: compact ? 36 : 44, lineHeight: 1.2, color: palette.text }}>
                  {item}
                </div>
              </div>
            ))}
          </div>
        </div>
      );

    case "stat":
      return (
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              fontSize: compact ? Math.round(statSize(slide.value) * COMPACT) : statSize(slide.value),
              fontWeight: 700,
              lineHeight: 0.95,
              letterSpacing: -8,
              color: palette.accent
            }}
          >
            {slide.value}
          </div>
          <div style={{ display: "flex", fontSize: compact ? 40 : 52, lineHeight: 1.2, color: palette.text, marginTop: 28 }}>
            {slide.label}
          </div>
        </div>
      );

    case "closing":
      return (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
          <div style={headline(88)}>{slide.headline}</div>
          <div
            style={{
              display: "flex",
              marginTop: compact ? 40 : 64,
              padding: "28px 52px",
              borderRadius: 999,
              background: palette.accentFill,
              color: palette.onAccent,
              fontSize: compact ? 36 : 44,
              fontWeight: 700
            }}
          >
            {slide.cta}
          </div>
          {slide.link ? (
            <div style={{ display: "flex", fontSize: 32, color: palette.muted, marginTop: 32 }}>{slide.link}</div>
          ) : null}
        </div>
      );
  }
}

function slideCopyLength(slide: CarouselSlide): number {
  switch (slide.type) {
    case "cover":
    case "statement":
      return slide.headline.length + (slide.body?.length ?? 0);
    case "list":
      return slide.headline.length + slide.items.join("").length;
    case "stat":
      return slide.value.length + slide.label.length;
    case "closing":
      return slide.headline.length + slide.cta.length + (slide.link?.length ?? 0);
  }
}

export function CarouselSlideView({
  carousel,
  index,
  imageSrc
}: {
  carousel: Carousel;
  index: number;
  /**
   * Maps a slide's image URL to what to draw. The server passes data URIs it
   * fetched itself (and null for anything it refused); the browser preview
   * omits this and loads the URL directly.
   */
  imageSrc?: (url: string) => string | null;
}): JSX.Element {
  const slide = carousel.slides[index];
  const palette = paletteFor(carousel);
  const src = slide.image ? (imageSrc ? imageSrc(slide.image) : slide.image) : null;
  const isCover = slide.type === "cover";
  const kind = isCover ? "cover" : "other";
  const bandHeight =
    slideCopyLength(slide) > LONG_COPY[kind] ? IMAGE_BAND_HEIGHT_LONG[kind] : IMAGE_BAND_HEIGHT[kind];
  const glow =
    carousel.template === "bold-dark"
      ? `radial-gradient(circle at 88% 8%, ${rgba(palette.accent, 0.28)}, ${rgba(palette.accent, 0)} 48%)`
      : undefined;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        boxSizing: "border-box",
        width: CAROUSEL_SIZE.width,
        height: CAROUSEL_SIZE.height,
        background: palette.background,
        // Omitted, not undefined: satori parses any key that's present.
        ...(glow ? { backgroundImage: glow } : {}),
        color: palette.text,
        fontFamily: "Inter",
        overflow: "hidden"
      }}
    >
      {src ? <Image height={bandHeight} src={src} /> : null}
      {/* Yoga defaults flexShrink to 0, so shrinking has to be asked for at
          every level or overflowing copy pushes the footer off the slide. */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flexGrow: 1,
          flexShrink: 1,
          minHeight: 0,
          padding: `${src ? 72 : PAD}px ${PAD}px ${PAD - 24}px`
        }}
      >
        {/* minHeight 0 + hidden: copy that somehow outgrows the slide clips here
            instead of shoving the footer off the bottom edge. */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flexGrow: 1,
            flexShrink: 1,
            minHeight: 0,
            overflow: "hidden",
            justifyContent: src ? "flex-start" : "center"
          }}
        >
          <Body compact={Boolean(src)} palette={palette} slide={slide} />
        </div>
        <Footer index={index} palette={palette} showSwipe={isCover} total={carousel.slides.length} />
      </div>
    </div>
  );
}
