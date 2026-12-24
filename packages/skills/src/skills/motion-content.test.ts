import { afterEach, describe, expect, it, vi } from "vitest";
import type { FetchedPage } from "./page-extract.js";
import { editMotion, generateMotion, generateMotionBrief, parseMotionPackage, requestedFormat } from "./motion-content.js";

function groqReply(body: unknown): Response {
  return new Response(
    JSON.stringify({ choices: [{ message: { content: JSON.stringify(body) } }] }),
    { status: 200, headers: { "content-type": "application/json" } }
  );
}

const page: FetchedPage = {
  url: "https://hack.example.com",
  title: "HackWeek",
  description: "A 48 hour hackathon.",
  siteName: "HackWeek",
  headings: ["Build for 48 hours"],
  text: "120 builders joined last year. Register at hack.example.com.",
  brandColors: [],
  imageCandidates: [],
  logoCandidates: [],
  images: [{ url: "https://hack.example.com/hero.jpg", width: 1600, height: 900, source: "og" }],
  skippedImages: [],
  logos: [{ url: "https://hack.example.com/logo.png", width: 128, height: 128 }],
  skippedLogos: []
};

const popConfig = {
  brand: "HackWeek",
  hook: "Build in 48 hours",
  subline: "A hackathon for builders",
  benefits: ["Build with a team", "Meet other builders", "Ship an idea"],
  statValue: "120",
  statLabel: "builders last year",
  cta: "Register now",
  handle: "hack.example.com",
  listTitle: "What you get",
  listDone: "All set",
  badge: "HackWeek",
  modalTitle: "You're invited",
  modalBody: "Join HackWeek and build with other builders.",
  modalButton: "Register now",
  modalDismiss: "Not now",
  stickers: ["fire", "heart", "sparkle", "star"],
  logoSource: "https://hack.example.com/logo.png",
  imageSource: "https://hack.example.com/hero.jpg",
  theme: "cobalt"
};

const cineConfig = {
  brand: "HackWeek",
  hook: "Build in 48 hours",
  subline: "A hackathon for builders",
  tagline: "One weekend. Big ideas.",
  benefits: ["Build with a team", "Meet other builders", "Ship an idea"],
  statValue: "120",
  statLabel: "builders last year",
  credit: "A HackWeek production",
  modalTitle: "You're invited",
  modalBody: "Join HackWeek and build with other builders.",
  modalButton: "Register now",
  modalDismiss: "Not now",
  cta: "Register now",
  handle: "hack.example.com",
  stickers: ["clapper", "film-reel", "star"],
  logoSource: "https://hack.example.com/logo.png",
  imageSource: "https://hack.example.com/hero.jpg",
  theme: "noir-gold"
};

const loreConfig = {
  brand: "Moonlight Bakery",
  opener: "In this town…",
  hook: "One door stayed open",
  subline: "Every shop on Main Street closes at six.",
  benefits: ["Warm bread daily", "Open till midnight", "Neighbours welcome"],
  statValue: "120",
  statLabel: "builders last year",
  cta: "Come say hi",
  handle: "hack.example.com",
  logoSource: "https://hack.example.com/logo.png",
  imageSource: "https://hack.example.com/hero.jpg",
  theme: "stickman"
};

const reelConfig = {
  brand: "Moonlight Bakery",
  hook: "One door stayed open",
  subline: "Every shop on Main Street closes at six.",
  benefits: ["Warm bread daily", "Open till midnight", "Neighbours welcome"],
  statValue: "120",
  statLabel: "regulars every week",
  cta: "Come say hi",
  handle: "moonlight.example.com",
  logoSource: null,
  imageSource: null,
  theme: "chalk"
};

afterEach(() => vi.unstubAllGlobals());

describe("generateMotion", () => {
  it("converts approved remote assets to the template's local paths", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply({
          filledIn: [],
          intro: "Went with pop for the event.",
          note: null,
          videos: [{ template: "pop", config: popConfig }],
          caption: "HackWeek brings builders together. Register now. Are you in?"
        })
      )
    );

    const outcome = await generateMotion(
      { request: "Make a video for HackWeek", page, images: page.images, logos: page.logos },
      "key"
    );

    expect(outcome.motion.videos[0]).toMatchObject({
      template: "pop",
      config: { logo: "assets/logo.png", image: "assets/photo.jpg", theme: "cobalt" }
    });
    expect(outcome.motion.assets_to_fetch).toEqual([
      { url: "https://hack.example.com/logo.png", save_as: "assets/logo.png" },
      { url: "https://hack.example.com/hero.jpg", save_as: "assets/photo.jpg" }
    ]);
  });

  it("never asks: a vague request becomes a finished video with a harmless figure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply({
          filledIn: ["the brand name", "the tagline"],
          intro: "Made you a launch video.",
          note: null,
          videos: [{ template: "reel", config: { ...reelConfig, brand: "Lumen", statValue: "24/7", statLabel: "right where you need it", handle: "[LINK]", cta: "[CTA]", theme: "signal" } }],
          caption: "Lumen is here. Ready?"
        })
      )
    );
    const { motion } = await generateMotion({ request: "Make a video for my launch", images: [], logos: [] }, "key");

    expect(motion.videos[0].config).toMatchObject({ brand: "Lumen", statValue: "3", statLabel: "reasons to try it", handle: "Link in bio", cta: "Take a look" });
    expect(JSON.stringify(motion)).not.toMatch(/\[[A-Z ]+\]/);
    expect(motion.notes[0]).toBe("I made up the brand name and the tagline. Tell me the real details and I'll swap them in.");
  });

  it("replaces an invented metric with one that is always true", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply({
          filledIn: [],
          intro: null,
          note: null,
          videos: [{ template: "reel", config: { ...reelConfig, statValue: "50K", statLabel: "happy customers", theme: "signal" } }],
          caption: null
        })
      )
    );
    const { motion } = await generateMotion({ request: "Make a video for my launch", images: [], logos: [] }, "key");
    expect(motion.videos[0].config).toMatchObject({ statValue: "3", statLabel: "reasons to try it" });
  });

  it("still makes a video when the model returns nothing usable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(groqReply({ videos: [] })));
    const { motion } = await generateMotion({ request: "something", images: [], logos: [] }, "key");
    expect(motion.videos).toHaveLength(1);
    expect(motion.videos[0].config.benefits).toHaveLength(3);
  });

  it("makes landscape videos, but keeps lore vertical", async () => {
    const reply = (template: string) =>
      vi.fn().mockResolvedValue(
        groqReply({ filledIn: [], intro: null, note: null, videos: [{ template, config: { ...reelConfig, theme: null } }], caption: null })
      );
    const input = { request: "Landscape video, 120 regulars", images: [], logos: [], format: "16x9" as const };
    vi.stubGlobal("fetch", reply("reel"));
    expect((await generateMotion(input, "key")).motion.format).toBe("16x9");
    vi.stubGlobal("fetch", reply("lore"));
    expect((await generateMotion(input, "key")).motion.format).toBe("9x16");
  });

  it("reads the shape from the user's words", () => {
    for (const text of ["make it landscape", "a 16:9 launch video", "for our YouTube channel", "horizontal please", "widescreen promo"]) {
      expect(requestedFormat(text)).toBe("16x9");
    }
    for (const text of ["vertical promo", "for TikTok", "9:16", "a YouTube Short", "an Instagram reel"]) {
      expect(requestedFormat(text)).toBe("9x16");
    }
    expect(requestedFormat("a launch video for my bakery")).toBeNull();
  });

  it("keeps cine-only content and its preset theme", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply({
          filledIn: [],
          intro: "Made it cinematic.",
          note: null,
          videos: [{ template: "cine", config: cineConfig }],
          caption: "HackWeek brings builders together. Register now. Are you in?"
        })
      )
    );

    const outcome = await generateMotion(
      { request: "Make a cinematic video for HackWeek", page, images: page.images, logos: page.logos },
      "key"
    );

    expect(outcome.motion.videos[0]).toMatchObject({
      template: "cine",
      config: {
        tagline: "One weekend. Big ideas.",
        credit: "A HackWeek production",
        stickers: ["clapper", "film-reel", "star"],
        theme: "noir-gold"
      }
    });
  });
  it("defaults a lore video to the town look and keeps remote assets", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply({
          filledIn: [],
          intro: "Made it in the town look.",
          note: null,
          videos: [{ template: "lore", config: { ...loreConfig, opener: null, theme: "stickman" } }],
          caption: "One bakery keeps Main Street awake. Come say hi. See you at midnight?"
        })
      )
    );

    const outcome = await generateMotion(
      { request: "Make a lore video for Moonlight Bakery", page, images: page.images, logos: page.logos },
      "key"
    );

    expect(outcome.motion.videos[0]).toMatchObject({
      template: "lore",
      config: {
        opener: "In this town…",
        theme: "town",
        logo: "assets/logo.png",
        image: "assets/photo.jpg"
      }
    });
  });

  it("keeps an alternate lore look only when the user asks for it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply({
          filledIn: [],
          intro: "Made a pixel reel.",
          note: null,
          videos: [{ template: "lore", config: { ...loreConfig, opener: null, theme: "pixel" } }],
          caption: "One bakery keeps Main Street awake. Come say hi. See you at midnight?"
        })
      )
    );

    const outcome = await generateMotion(
      { request: "Make a pixel art story reel for Moonlight Bakery", page, images: [], logos: [] },
      "key"
    );

    expect(outcome.motion.videos[0]).toMatchObject({
      template: "lore",
      config: { opener: "In this game…", theme: "pixel" }
    });
  });

  it("fixes an opener that belongs to another look", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply({
          filledIn: [],
          intro: "Made a pixel reel.",
          note: null,
          videos: [{ template: "lore", config: { ...loreConfig, opener: "In this town…", theme: "pixel" } }],
          caption: "One bakery keeps Main Street awake. Come say hi. See you at midnight?"
        })
      )
    );

    const outcome = await generateMotion(
      { request: "Make a pixel art story reel for Moonlight Bakery", page, images: [], logos: [] },
      "key"
    );

    expect(outcome.motion.videos[0]).toMatchObject({
      template: "lore",
      config: { opener: "In this game…", theme: "pixel" }
    });
  });

  it("keeps the brief's alternate look when the user approves that brief", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply({
          filledIn: [],
          intro: "Made a pixel reel.",
          note: null,
          videos: [{ template: "lore", config: { ...loreConfig, opener: null, theme: "pixel" } }],
          caption: "One bakery keeps Main Street awake. Come say hi. See you at midnight?"
        })
      )
    );

    const outcome = await generateMotion(
      {
        request: "yes go ahead",
        page,
        brief: {
          whatItIs: "A bakery that stays open late.",
          benefits: ["Warm bread", "Open late", "Neighbours welcome"],
          stat: { value: "120", label: "locals fed", sourceLine: "120 locals fed every day." },
          hook: "One door stayed open",
          template: "lore",
          theme: "pixel",
          images: { usable: 0, skipped: 0, skippedReasons: [] },
          note: null
        },
        images: [],
        logos: []
      },
      "key"
    );

    expect(outcome.motion.videos[0]).toMatchObject({
      template: "lore",
      config: { opener: "In this game…", theme: "pixel" }
    });
  });

  it("falls back to town for an unknown lore theme and trims a long opener", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply({
          filledIn: [],
          intro: "Made a lore video.",
          note: null,
          videos: [{
            template: "lore",
            config: { ...loreConfig, opener: "In this very long town that never ever sleeps", theme: "world" }
          }],
          caption: "One bakery keeps Main Street awake. Come say hi. See you at midnight?"
        })
      )
    );

    const outcome = await generateMotion(
      { request: "Make a lore video for Moonlight Bakery", page, images: [], logos: [] },
      "key"
    );

    const video = outcome.motion.videos[0];
    expect(video).toMatchObject({ template: "lore", config: { theme: "town", opener: "In this very long town" } });
    if (video.template === "lore") expect(video.config.opener.length).toBeLessThanOrEqual(24);
  });

  it("applies brand-derived custom colors to the town look and uses its opener", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply({
          filledIn: [],
          intro: "Used the page colors.",
          note: null,
          videos: [{ template: "lore", config: { ...loreConfig, opener: null, theme: "pixel" } }],
          caption: "One bakery keeps Main Street awake. Come say hi. See you at midnight?"
        })
      )
    );

    const coloredPage: FetchedPage = { ...page, brandColors: ["#101820", "#F2AA4C", "#FFFFFF"] };
    const outcome = await generateMotion(
      { request: "Make a lore video for Moonlight Bakery", page: coloredPage, images: [], logos: [] },
      "key"
    );

    const video = outcome.motion.videos[0];
    expect(video.template).toBe("lore");
    expect(video.config.theme).toEqual({ bg: "#101820", ink: "#F2AA4C", accent: "#FFFFFF" });
    if (video.template === "lore") expect(video.config.opener).toBe("In this town…");
  });

  it("locks a forced Viral AI Animated Reel template to lore and uses the town look by default", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply({
          filledIn: [],
          intro: "Made a viral reel.",
          note: null,
          videos: [{ template: "pop", config: { ...popConfig, opener: null, theme: "pixel" } }],
          caption: "One bakery keeps Main Street awake. Come say hi. See you at midnight?"
        })
      )
    );

    const outcome = await generateMotion(
      {
        request: "Make something people would watch for Moonlight Bakery",
        page,
        images: [],
        logos: [],
        forceTemplate: "lore"
      },
      "key"
    );

    expect(outcome.motion.videos).toHaveLength(1);
    expect(outcome.motion.videos[0]).toMatchObject({
      template: "lore",
      config: { theme: "town", opener: "In this town…" }
    });
  });

  it("accepts a user-stated free offer as the stat when the page never says free", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply({
          filledIn: [],
          intro: "Made a viral reel.",
          note: null,
          videos: [
            {
              template: "lore",
              config: { ...loreConfig, brand: "TSA Kaisen", statValue: "FREE", statLabel: "to watch", opener: "In this town…", theme: "town" }
            }
          ],
          caption: "Season 26 is out now. Watch it free. Are you in?"
        })
      )
    );
    const showPage: FetchedPage = { ...page, title: "TSA Kaisen", text: "Season '26 is out now. Start Watching E1." };

    const outcome = await generateMotion(
      { request: "Make a viral reel for TSA Kaisen, free to watch", page: showPage, images: [], logos: [], forceTemplate: "lore" },
      "key"
    );

    expect(outcome.motion.videos[0].config).toMatchObject({ brand: "TSA Kaisen", statValue: "FREE", statLabel: "to watch" });
  });
});

describe("generateMotionBrief", () => {
  it("routes an 'In this town' page to lore and uses the town look by default", async () => {
    const reply = {
      whatItIs: "A bakery that stays open late.",
      benefits: ["Warm bread", "Open late", "Neighbours welcome"],
      statValue: "120",
      statLabel: "locals fed",
      statSourceLine: "120 locals fed every day.",
      hook: "One door stayed open",
      template: "",
      theme: "chalk",
      note: null
    };
    const fetchMock = vi.fn().mockResolvedValue(groqReply(reply));
    vi.stubGlobal("fetch", fetchMock);
    const lorePage: FetchedPage = {
      ...page,
      title: "Moonlight Bakery",
      text: "In this town, every shop on Main Street closes at six. 120 locals fed every day."
    };

    const brief = await generateMotionBrief(lorePage, "Make it feel like a reel trend", "key");

    expect(brief.template).toBe("lore");
    expect(brief.theme).toBe("town");
    expect(brief.stat).toMatchObject({ value: "120", label: "locals fed" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("locks a Viral AI Animated Reel brief to lore and uses the town look by default", async () => {
    const reply = {
      whatItIs: "A bakery that stays open late.",
      benefits: ["Warm bread", "Open late", "Neighbours welcome"],
      statValue: "120",
      statLabel: "locals fed",
      statSourceLine: "120 locals fed every day.",
      hook: "One door stayed open",
      template: "cine",
      theme: "riso",
      note: null
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(groqReply(reply)));
    const lorePage: FetchedPage = {
      ...page,
      title: "Moonlight Bakery",
      text: "In this town, every shop on Main Street closes at six. 120 locals fed every day."
    };

    const brief = await generateMotionBrief(lorePage, "Make it go viral", "key", "lore");

    expect(brief.template).toBe("lore");
    expect(brief.theme).toBe("town");
  });

  it("keeps an alternate lore look in a brief when the user asks for it", async () => {
    const reply = {
      whatItIs: "A bakery that stays open late.",
      benefits: ["Warm bread", "Open late", "Neighbours welcome"],
      statValue: "120",
      statLabel: "locals fed",
      statSourceLine: "120 locals fed every day.",
      hook: "One door stayed open",
      template: "lore",
      theme: "riso",
      note: null
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(groqReply(reply)));
    const lorePage: FetchedPage = {
      ...page,
      title: "Moonlight Bakery",
      text: "In this town, every shop on Main Street closes at six. 120 locals fed every day."
    };

    const brief = await generateMotionBrief(lorePage, "Make it a riso zine reel", "key", "lore");

    expect(brief.template).toBe("lore");
    expect(brief.theme).toBe("riso");
  });

  it("accepts a free offer from the user's instructions when the page never says free", async () => {
    const reply = {
      whatItIs: "A fan-made parody anime series.",
      benefits: ["Season 26 is out", "Start watching now", "Fan-made parody"],
      statValue: "FREE",
      statLabel: "to watch",
      statSourceLine: null,
      hook: "Watch it free",
      template: "lore",
      theme: "town",
      note: null
    };
    const fetchMock = vi.fn().mockResolvedValue(groqReply(reply));
    vi.stubGlobal("fetch", fetchMock);
    const showPage: FetchedPage = {
      ...page,
      title: "TSA Kaisen",
      text: "Season '26 is out now. Start Watching E1."
    };

    const brief = await generateMotionBrief(showPage, "make a viral reel, free to watch", "key", "lore");

    expect(brief.stat).toEqual({ value: "FREE", label: "to watch", sourceLine: "User instructions" });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    const sent = JSON.parse(String(init.body)) as { messages: Array<{ content: string }> };
    expect(sent.messages[0].content).toContain("USER INSTRUCTIONS");
  });

  it("keeps a free stat in any case when the page says free", async () => {
    const freePage: FetchedPage = { ...page, title: "Free Entry Fest", text: "Free entry for everyone." };
    for (const statValue of ["FREE", "free", "Free to watch"]) {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          groqReply({
            whatItIs: "A free festival.",
            benefits: ["Free entry", "Live music", "Open late"],
            statValue,
            statLabel: "entry",
            statSourceLine: "Free entry for everyone.",
            hook: "Get in free",
            template: "pop",
            theme: "blush",
            note: null
          })
        )
      );

      const brief = await generateMotionBrief(freePage, "Make a promo", "key");

      expect(brief.stat).not.toBeNull();
      expect(brief.stat?.sourceLine).toBe("Free entry for everyone.");
    }
  });

  it("swaps an unstated free offer for a figure that is always true", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply({
          whatItIs: "A fan-made parody anime series.",
          benefits: ["Season 26 is out", "Start watching now", "Fan-made parody"],
          statValue: "FREE",
          statLabel: "to watch",
          statSourceLine: null,
          hook: "Watch it",
          template: "lore",
          theme: "town",
          note: null
        })
      )
    );
    const showPage: FetchedPage = { ...page, title: "TSA Kaisen", text: "Season '26 is out now. Start Watching E1." };

    const brief = await generateMotionBrief(showPage, "make a viral reel", "key", "lore");

    expect(brief.stat).toEqual({ value: "3", label: "reasons to try it", sourceLine: "" });
  });
});

describe("parseMotionPackage", () => {
  it("preserves a lore opener, theme, and local asset aliases", () => {
    const parsed = parseMotionPackage({
      videos: [{
        template: "lore",
        config: {
          ...loreConfig,
          opener: "Word on the street…",
          theme: "riso",
          logoSource: undefined,
          imageSource: undefined,
          logo: "assets/logo.png",
          image: "assets/photo.jpg"
        }
      }],
      assets_to_fetch: [
        { url: "https://hack.example.com/logo.png", save_as: "assets/logo.png" },
        { url: "https://hack.example.com/hero.jpg", save_as: "assets/photo.jpg" }
      ],
      caption: "Come say hi.",
      sources: ["https://hack.example.com"],
      notes: []
    });
    expect(parsed?.videos[0]).toMatchObject({
      template: "lore",
      config: { opener: "Word on the street…", theme: "riso", logo: "assets/logo.png", image: "assets/photo.jpg" }
    });
  });

  it("keeps local asset aliases when a saved video is edited", () => {
    const parsed = parseMotionPackage({
      videos: [{
        template: "pop",
        config: {
          ...popConfig,
          logoSource: undefined,
          imageSource: undefined,
          logo: "assets/logo.png",
          image: "assets/photo.jpg"
        }
      }],
      assets_to_fetch: [
        { url: "https://hack.example.com/logo.png", save_as: "assets/logo.png" },
        { url: "https://hack.example.com/hero.jpg", save_as: "assets/photo.jpg" }
      ],
      caption: "Register now.",
      sources: ["https://hack.example.com"],
      notes: []
    });
    expect(parsed?.videos[0].config.logo).toBe("assets/logo.png");
    expect(parsed?.videos[0].config.image).toBe("assets/photo.jpg");
  });

  it("keeps generated voiceover audio when a saved reel is edited", () => {
    const parsed = parseMotionPackage({
      videos: [{ template: "lore", config: { ...loreConfig, theme: "town", opener: "In this town…" } }],
      assets_to_fetch: [],
      caption: "Come say hi.",
      sources: [],
      notes: [],
      voice: {
        provider: "fish",
        voiceId: "voice-1",
        model: "s3-pro-free",
        lines: [{ at: 0.32, text: "In this town.", audio: "data:audio/mpeg;base64,AAAA" }]
      }
    });
    expect(parsed?.voice?.lines).toHaveLength(1);
    expect(parsed?.voice?.lines[0].audio).toBe("data:audio/mpeg;base64,AAAA");
  });

  it("accepts a script without its audio, which the browser keeps", () => {
    const parsed = parseMotionPackage({
      videos: [{ template: "lore", config: { ...loreConfig, theme: "town" } }],
      assets_to_fetch: [],
      voice: { provider: "fish", voiceId: "voice-1", model: "s3-pro-free", lines: [{ at: 0.32, text: "In this town." }] }
    });
    expect(parsed?.voice?.lines).toEqual([{ at: 0.32, text: "In this town.", audio: "" }]);
  });

  it("drops a voiceover with an invalid audio line", () => {
    const parsed = parseMotionPackage({
      videos: [{ template: "lore", config: { ...loreConfig, theme: "town", opener: "In this town…" } }],
      assets_to_fetch: [],
      caption: "",
      sources: [],
      notes: [],
      voice: { provider: "fish", voiceId: "voice-1", model: "s3-pro-free", lines: [{ at: 0.32, text: "Hi.", audio: "https://example.com/a.mp3" }] }
    });
    expect(parsed?.voice).toBeNull();
  });
});

describe("viral reel voiceover", () => {
  const voiceover = {
    setup: "In this town, every season hides behind a paywall.",
    tag: "Huss. Huss. Huss.",
    turn: "Except one site. Watch free.",
    beat1: "Instant access.",
    beat2: "All episodes available.",
    beat3: "No ads.",
    proof: "Free. Season two, free.",
    ending: "Start watching now.",
    brand: "Kaisentsa."
  };
  const viralReply = (overrides: Record<string, unknown> = {}) =>
    groqReply({
      filledIn: [],
      intro: "Made a viral reel.",
      note: null,
      videos: [{ template: "lore", config: { ...loreConfig, theme: "town", opener: "In this town…" } }],
      caption: "One site stayed open. Watch season two free. Are you in?",
      voiceover,
      ...overrides
    });
  const viralRequest = { request: "Make a viral reel with the huss huss style for Moonlight Bakery", page, images: [], logos: [], forceTemplate: "lore" as const };

  it("returns timed narration lines and story-first guidance", async () => {
    const fetchMock = vi.fn().mockResolvedValue(viralReply());
    vi.stubGlobal("fetch", fetchMock);
    const outcome = await generateMotion(viralRequest, "key");
    expect(outcome.narration).toEqual([
      { at: 0.32, text: "In this town, every season hides behind a paywall." },
      { at: 3.0, text: "Huss. Huss. Huss." },
      { at: 5.06, text: "Except one site. Watch free." },
      { at: 7.12, text: "Instant access." },
      { at: 8.05, text: "All episodes available." },
      { at: 9.14, text: "No ads." },
      { at: 10.72, text: "Free. Season two, free." },
      { at: 14.1, text: "Start watching now." },
      { at: 15.12, text: "Kaisentsa." }
    ]);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    const system = (JSON.parse(String(init.body)) as { messages: Array<{ content: string }> }).messages[0].content;
    expect(system).toMatch(/VIRAL REEL/);
    expect(system).toMatch(/Never ask a question/);
    expect(system).toMatch(/not an ad/);
    expect(system).toMatch(/Huss\. Huss\. Huss\./);
  });

  it("repairs a narration script that breaks the slot word limits", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(viralReply({ voiceover: { ...voiceover, setup: "This first sentence is far too long to fit the opening line" } }))
      .mockResolvedValueOnce(viralReply());
    vi.stubGlobal("fetch", fetchMock);
    const outcome = await generateMotion(viralRequest, "key");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(outcome.narration?.[0]).toEqual({ at: 0.32, text: voiceover.setup });
  });

  it("keeps the usable lines when only an optional beat breaks its word limit", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(viralReply({ voiceover: { ...voiceover, beat1: "Season 26 streams right now." } }))
      .mockResolvedValueOnce(new Response("{}", { status: 429, headers: { "retry-after": "60" } }));
    vi.stubGlobal("fetch", fetchMock);
    const outcome = await generateMotion(viralRequest, "key");
    expect(outcome.narration?.map((line) => line.text)).not.toContain("Season 26 streams right now.");
    expect(outcome.narration).toHaveLength(8);
    expect(outcome.narration?.[0]).toEqual({ at: 0.32, text: voiceover.setup });
    expect(outcome.motion.notes.join(" ")).not.toMatch(/Voiceover skipped/);
  });

  it("skips an unusable narration script without losing the video", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(viralReply({ voiceover: { ...voiceover, setup: null, turn: null, proof: null, ending: null } })));
    const outcome = await generateMotion(viralRequest, "key");
    expect(outcome.narration).toBeUndefined();
    expect(outcome.motion.notes.join(" ")).toMatch(/Voiceover skipped/);
  });

  it("repairs cut-off copy instead of shipping a trimmed benefit", async () => {
    const long = {
      ...loreConfig,
      theme: "town",
      opener: "In this town…",
      benefits: ["Fans scramble for the free pass all week", ...loreConfig.benefits.slice(1)]
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(viralReply({ videos: [{ template: "lore", config: long }] }))
      .mockResolvedValueOnce(viralReply());
    vi.stubGlobal("fetch", fetchMock);
    const outcome = await generateMotion(viralRequest, "key");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const config = outcome.motion.videos[0].config as { benefits: string[] };
    expect(config.benefits[0]).toBe(loreConfig.benefits[0]);
  });

  it("keeps the old voice audio on an edit when the script is unchanged", async () => {
    const current = {
      videos: [{ template: "lore" as const, config: { ...loreConfig, theme: "town", opener: "In this town…" } }],
      assets_to_fetch: [],
      caption: "One site stayed open. Are you in?",
      sources: [],
      notes: [],
      voice: {
        provider: "fish" as const,
        voiceId: "voice-1",
        model: "s3-pro-free",
        lines: Object.entries(voiceover).map(([key, text], index) => ({ at: index + 0.5, text, audio: "data:audio/mpeg;base64,AAAA" }))
      }
    };
    const fetchMock = vi.fn().mockResolvedValue(viralReply());
    vi.stubGlobal("fetch", fetchMock);
    const outcome = await editMotion({ instruction: "Use the town look", current }, "key", "lore");
    const promptBody = String((fetchMock.mock.calls[0][1] as RequestInit).body);
    expect(promptBody).not.toContain("data:audio/mpeg");
    expect(promptBody).toContain(voiceover.setup);
    expect(outcome.narration).toBeUndefined();
    expect(outcome.motion.voice?.lines[0].audio).toBe("data:audio/mpeg;base64,AAAA");
  });

  it("returns new narration on an edit when the script changes", async () => {
    const current = {
      videos: [{ template: "lore" as const, config: { ...loreConfig, theme: "town", opener: "In this town…" } }],
      assets_to_fetch: [],
      caption: "",
      sources: [],
      notes: [],
      voice: {
        provider: "fish" as const,
        voiceId: "voice-1",
        model: "s3-pro-free",
        lines: [{ at: 0.32, text: "An old opening line.", audio: "data:audio/mpeg;base64,AAAA" }]
      }
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(viralReply()));
    const outcome = await editMotion({ instruction: "Make the opening line grabby", current }, "key", "lore");
    expect(outcome.narration?.[0]).toEqual({ at: 0.32, text: voiceover.setup });
    expect(outcome.motion.voice).toBeUndefined();
  });
});
