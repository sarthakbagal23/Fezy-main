import { afterEach, describe, expect, it, vi } from "vitest";
import { CAROUSEL_LIMITS, type Carousel, type CarouselSlide } from "@muse/shared";
import {
  editCarousel,
  enforce,
  findProblems,
  fitText,
  generateCarousel,
  isReadableAccent,
  normalizeSlide,
  parseCarousel,
  parseColor,
  untracedNumbers
} from "./carousel-content.js";
import { carouselMaker } from "./carousel-maker.js";

const SLIDES: CarouselSlide[] = [
  { type: "cover", headline: "48 hours to build something real", image: null },
  { type: "statement", headline: "Teams of four, one weekend", body: "Bring an idea or find a team on Friday night.", image: null },
  { type: "list", headline: "What you get", items: ["Mentors on call", "Free food", "Prizes"], image: null },
  { type: "stat", value: "120", label: "builders last year", image: null },
  { type: "closing", headline: "Seats go fast", cta: "Register by Nov 1", link: "hack.example.com", image: null }
];

const SOURCES = "HackWeek is a 48 hour hackathon. 120 builders joined last year. Register by Nov 1 at hack.example.com.";

/** A Groq chat-completions response whose message content is `body`. */
function groqReply(body: unknown): Response {
  return new Response(
    JSON.stringify({ choices: [{ message: { content: JSON.stringify(body) } }] }),
    { status: 200, headers: { "content-type": "application/json" } }
  );
}

function modelSlide(partial: Record<string, unknown>): Record<string, unknown> {
  return {
    keep: null, type: null, headline: null, body: null, items: null,
    value: null, label: null, cta: null, link: null, image: null,
    ...partial
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fitText", () => {
  it("leaves short text alone", () => {
    expect(fitText("Short", 10)).toBe("Short");
  });

  it("prefers a clause break when one keeps most of the text", () => {
    expect(fitText("Next.js 15 is here – upgrade faster, cache smarter, code more", 60)).toBe(
      "Next.js 15 is here – upgrade faster, cache smarter"
    );
  });

  it("cuts at a word boundary, never mid-word", () => {
    const out = fitText("Seats go fast so register before the deadline", 20);
    expect(out.length).toBeLessThanOrEqual(20);
    expect("Seats go fast so register before the deadline".startsWith(out)).toBe(true);
    expect(out).toBe("Seats go fast so");
  });
});

describe("untracedNumbers", () => {
  it("accepts numbers that appear in the sources", () => {
    expect(untracedNumbers(["48 hours, 120 builders"], SOURCES)).toEqual([]);
  });

  it("flags numbers the sources never mention", () => {
    expect(untracedNumbers(["500 builders"], SOURCES)).toEqual(["500"]);
  });

  it("does not match a number inside a larger one", () => {
    expect(untracedNumbers(["12 teams"], "We had 120 people")).toEqual(["12"]);
  });

  it("treats 12,000 and 12000 as the same claim", () => {
    expect(untracedNumbers(["12,000 signups"], "over 12000 signups")).toEqual([]);
  });

  it("accepts an abbreviated form of a sourced figure", () => {
    expect(untracedNumbers(["$1.2M raised"], "We raised $1,200,000 in seed funding")).toEqual([]);
  });

  it("ignores bracketed placeholders and allowed counts", () => {
    expect(untracedNumbers(["Join us [DATE 2026]", "3 reasons"], "", ["3"])).toEqual([]);
  });
});

describe("normalizeSlide", () => {
  it("drops fields a slide type does not use", () => {
    expect(normalizeSlide(modelSlide({ type: "stat", value: "120", label: "builders", headline: "x" }))).toEqual({
      type: "stat",
      value: "120",
      label: "builders",
      image: null
    });
  });

  it("rejects slides with nothing to render", () => {
    expect(normalizeSlide(modelSlide({ type: "list", headline: "Empty", items: [] }))).toBeNull();
    expect(normalizeSlide(modelSlide({ type: "unknown", headline: "?" }))).toBeNull();
  });
});

describe("findProblems", () => {
  const ctx = { sources: SOURCES, allowEmoji: false };

  it("passes a well-formed carousel", () => {
    expect(findProblems(SLIDES, ctx)).toEqual([]);
  });

  it("reports over-limit fields with their length", () => {
    const long = "x".repeat(CAROUSEL_LIMITS.headline + 5);
    const problems = findProblems([{ ...SLIDES[0], headline: long } as CarouselSlide, ...SLIDES.slice(1)], ctx);
    expect(problems.some((p) => p.includes(`Slide 1 headline is ${long.length} chars`))).toBe(true);
  });

  it("reports structure, clichés, emoji, hashtags and invented numbers", () => {
    const slides: CarouselSlide[] = [
      { type: "statement", headline: "A game-changer for builders 🚀", image: null },
      { type: "statement", headline: "Join #hackweek", image: null },
      { type: "stat", value: "900", label: "sponsors", image: null }
    ];
    const problems = findProblems(slides, ctx).join("\n");
    expect(problems).toContain("Slide 1 must be a cover");
    expect(problems).toContain("last slide must be a closing");
    expect(problems).toContain("game-changer");
    expect(problems).toContain("emoji");
    expect(problems).toContain("hashtag");
    expect(problems).toContain('"900"');
  });
});

describe("enforce", () => {
  it("trims to the hard limits and strips emoji and hashtags", () => {
    const { slides } = enforce(
      [
        { type: "cover", headline: `Build it 🚀 #hackweek ${"word ".repeat(20)}`, image: null },
        ...SLIDES.slice(1)
      ],
      { sources: SOURCES, allowEmoji: false }
    );
    const cover = slides[0] as Extract<CarouselSlide, { type: "cover" }>;
    expect(cover.headline.length).toBeLessThanOrEqual(CAROUSEL_LIMITS.headline);
    expect(cover.headline).not.toMatch(/🚀|#/);
  });

  it("drops a stat slide whose number can't be traced, and says so", () => {
    const { slides, warnings } = enforce(
      [...SLIDES.slice(0, 3), { type: "stat", value: "10x", label: "faster", image: null }, SLIDES[4]],
      { sources: SOURCES, allowEmoji: false }
    );
    expect(slides.some((s) => s.type === "stat")).toBe(false);
    expect(warnings[0]).toContain("10x");
  });
});

describe("colours", () => {
  it("parses hex and common names", () => {
    expect(parseColor("#abc")).toBe("#AABBCC");
    expect(parseColor("red")).toBe("#E11D48");
    expect(parseColor("not a colour")).toBeNull();
  });

  it("rejects an accent that disappears into the background", () => {
    expect(isReadableAccent("#0B0B10", "bold-dark")).toBe(false);
    expect(isReadableAccent("#FFFFFF", "clean-light")).toBe(false);
    expect(isReadableAccent("#7C5CFF", "bold-dark")).toBe(true);
    expect(isReadableAccent("#FFFFFF", "color-block")).toBe(true);
  });
});

describe("parseCarousel", () => {
  it("clamps client-supplied text so the renderer never overflows", () => {
    const parsed = parseCarousel({
      template: "clean-light",
      theme: { accent_color: "javascript:alert(1)" },
      slides: [
        { type: "cover", headline: "y ".repeat(80), image: "file:///etc/passwd" },
        { type: "list", headline: "Items", items: ["a", "b", "c", "d", "e", "f"], image: null }
      ],
      caption: "Caption",
      sources: ["https://example.com", "javascript:void(0)"]
    });

    expect(parsed).not.toBeNull();
    expect(parsed!.theme.accent_color).toBe("#2563EB");
    expect((parsed!.slides[0] as { headline: string }).headline.length).toBeLessThanOrEqual(CAROUSEL_LIMITS.headline);
    expect(parsed!.slides[0].image).toBeNull();
    expect((parsed!.slides[1] as { items: string[] }).items).toHaveLength(CAROUSEL_LIMITS.listItems);
    expect(parsed!.sources).toEqual(["https://example.com"]);
  });

  it("returns null for something that isn't a carousel", () => {
    expect(parseCarousel(null)).toBeNull();
    expect(parseCarousel({ slides: [] })).toBeNull();
  });
});

describe("generateCarousel", () => {
  const modelCarousel = {
    intro: "Went with bold-dark since it's an event.",
    note: null,
    template: "bold-dark",
    accent_color: null,
    slides: [
      modelSlide({ type: "cover", headline: "48 hours to build something real" }),
      modelSlide({ type: "statement", headline: "Teams of four, one weekend" }),
      modelSlide({ type: "stat", value: "120", label: "builders last year" }),
      modelSlide({ type: "closing", headline: "Seats go fast", cta: "Register by Nov 1", image: "https://evil.example/x.png" })
    ],
    caption: "48 hours, 120 builders. Are you in?"
  };

  it("returns a renderable carousel and drops images it wasn't given", async () => {
    const fetchMock = vi.fn().mockResolvedValue(groqReply(modelCarousel));
    vi.stubGlobal("fetch", fetchMock);

    const outcome = await generateCarousel({ request: SOURCES, images: [] }, "key");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(outcome.carousel.template).toBe("bold-dark");
    expect(outcome.carousel.theme.accent_color).toBe("#7C5CFF");
    expect(outcome.carousel.slides).toHaveLength(4);
    expect(outcome.carousel.slides[3].image).toBeNull();
    expect(outcome.warnings).toEqual([]);
  });

  it("runs one repair round when the first draft breaks a rule", async () => {
    const broken = {
      ...modelCarousel,
      slides: [modelSlide({ type: "cover", headline: "z".repeat(90) }), ...modelCarousel.slides.slice(1)]
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(groqReply(broken))
      .mockResolvedValueOnce(groqReply(modelCarousel));
    vi.stubGlobal("fetch", fetchMock);

    const outcome = await generateCarousel({ request: SOURCES, images: [] }, "key");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const repairPrompt = JSON.parse(fetchMock.mock.calls[1][1].body).messages.at(-1).content;
    expect(repairPrompt).toContain("Slide 1 headline is 90 chars");
    expect((outcome.carousel.slides[0] as { headline: string }).headline).toBe("48 hours to build something real");
  });

  it("tries again instead of asking when the first draft is too thin", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(groqReply({ ...modelCarousel, slides: [] }))
      .mockResolvedValueOnce(groqReply({ ...modelCarousel, slides: [] }))
      .mockResolvedValue(groqReply(modelCarousel));
    vi.stubGlobal("fetch", fetchMock);
    const outcome = await generateCarousel({ request: "make a carousel", images: [] }, "key");
    expect(outcome.carousel.slides.length).toBeGreaterThanOrEqual(3);
  });
});

describe("editCarousel", () => {
  const current: Carousel = {
    template: "bold-dark",
    theme: { accent_color: "#7C5CFF" },
    slides: SLIDES,
    caption: "Original caption?",
    sources: ["https://hack.example.com"]
  };

  it("copies kept slides verbatim and applies the change", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply({
          intro: "Shortened slide 2.",
          note: null,
          template: null,
          accent_color: null,
          slides: [
            modelSlide({ keep: 1 }),
            modelSlide({ type: "statement", headline: "Four per team" }),
            modelSlide({ keep: 3 }),
            modelSlide({ keep: 4 }),
            modelSlide({ keep: 5 })
          ],
          caption: null
        })
      )
    );

    const outcome = await editCarousel({ instruction: "shorten slide 2", carousel: current, images: [] }, "key");

    expect(outcome.carousel.slides[0]).toEqual(SLIDES[0]);
    expect(outcome.carousel.slides[1]).toEqual({ type: "statement", headline: "Four per team", image: null });
    expect(outcome.carousel.slides.slice(2)).toEqual(SLIDES.slice(2));
    expect(outcome.carousel.caption).toBe("Original caption?");
    expect(outcome.carousel.sources).toEqual(current.sources);
  });

  it("maps a style request onto the template and keeps a readable accent", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply({
          intro: "Switched to the light template.",
          note: null,
          template: "clean-light",
          accent_color: null,
          slides: SLIDES.map((_, i) => modelSlide({ keep: i + 1 })),
          caption: null
        })
      )
    );

    const outcome = await editCarousel(
      { instruction: "make it lighter", carousel: { ...current, theme: { accent_color: "#FFFFFF" } }, images: [] },
      "key"
    );

    expect(outcome.carousel.template).toBe("clean-light");
    // White on the light template is unreadable, so it falls back to the default.
    expect(outcome.carousel.theme.accent_color).toBe("#2563EB");
    expect(outcome.carousel.slides).toEqual(SLIDES);
  });
});

describe("carouselMaker", () => {
  it("requires the server-side Groq key", async () => {
    const result = await carouselMaker.execute("create_carousel", { request: "x" }, {});
    expect(result.success).toBe(false);
  });

  it("refuses to edit without a carousel", async () => {
    const result = await carouselMaker.execute("edit_carousel", { instruction: "shorter" }, { groqApiKey: "k" });
    expect(result).toEqual({
      success: false,
      error: "There's no carousel in this chat to change yet. Tell me what to make one about."
    });
  });

  it("won't read a link to a private address, and drafts from the user's words instead", async () => {
    const fetchMock = vi.fn().mockImplementation(async () =>
      groqReply({ whatItIs: "A bakery", keyPoints: ["Bread"], facts: [], suggestedAngle: "Morning bread", note: null })
    );
    vi.stubGlobal("fetch", fetchMock);
    const result = await carouselMaker.execute(
      "draft_brief",
      { url: "http://169.254.169.254/latest/meta-data/", instructions: "for my bakery" },
      { groqApiKey: "k" }
    );
    expect(fetchMock.mock.calls.every(([url]) => String(url).startsWith("https://api.groq.com/"))).toBe(true);
    expect(result.success).toBe(true);
    expect((result.data as { note: string }).note).toContain("private network address");
  });
});
