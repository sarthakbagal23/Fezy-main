import { afterEach, describe, expect, it, vi } from "vitest";
import { viralReel } from "./viral-reel.js";

function groqReply(body: unknown): Response {
  return new Response(
    JSON.stringify({ choices: [{ message: { content: JSON.stringify(body) } }] }),
    { status: 200, headers: { "content-type": "application/json" } }
  );
}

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

const REQUEST =
  "Make something people would watch for Moonlight Bakery. 120 regulars every week. Come say hi at moonlight.example.com.";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const voicedReply = {
  filledIn: [],
  intro: "Made a viral reel.",
  note: null,
  videos: [{ template: "lore", config: { ...reelConfig, theme: "town", opener: "In this town…" } }],
  caption: "One door stayed open. Come say hi. See you at midnight?",
  voiceover: {
    setup: "In this town, every shop closes at six.",
    tag: "Huss. Huss. Huss.",
    turn: "One door stayed open.",
    beat1: null,
    beat2: null,
    beat3: null,
    proof: "120 regulars every week.",
    ending: "Come say hi.",
    brand: "Moonlight Bakery"
  }
};

function groqAndFish(fish: () => Response = () => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "content-type": "audio/mpeg" } })) {
  return vi.fn().mockImplementation(async (url: string) => (String(url).includes("api.fish.audio") ? fish() : groqReply(voicedReply)));
}

describe("viralReel", () => {
  it("lists the brief, create and edit actions under the viral-reel skill", () => {
    expect(viralReel.name).toBe("viral-reel");
    expect(viralReel.actions).toEqual(["draft_brief", "create_video", "edit_video"]);
  });

  it("always returns a lore video for create_video, even if the model picks another template", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply({
          filledIn: [],
          intro: "Made a viral reel.",
          note: null,
          videos: [{ template: "reel", config: reelConfig }],
          caption: "One bakery keeps Main Street awake. Come say hi. See you at midnight?"
        })
      )
    );

    const result = await viralReel.execute("create_video", { request: REQUEST }, { groqApiKey: "key" });

    expect(result.success).toBe(true);
    const data = result.data as {
      kind?: string;
      motion?: { videos: Array<{ template?: string; config?: { theme?: string; opener?: string } }> };
    };
    expect(data.kind).toBe("motion");
    expect(data.motion?.videos[0]).toMatchObject({
      template: "lore",
      config: { theme: "town", opener: "In this town…" }
    });
  });

  it("keeps an alternate look when the request asks for it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply({
          filledIn: [],
          intro: "Made a pixel reel.",
          note: null,
          videos: [{ template: "lore", config: { ...reelConfig, theme: "pixel" } }],
          caption: "One bakery keeps Main Street awake. Come say hi. See you at midnight?"
        })
      )
    );

    const result = await viralReel.execute(
      "create_video",
      { request: "Make a pixel art reel people would watch for Moonlight Bakery. 120 regulars every week." },
      { groqApiKey: "key" }
    );

    expect(result.success).toBe(true);
    const data = result.data as {
      motion?: { videos: Array<{ template?: string; config?: { theme?: string; opener?: string } }> };
    };
    expect(data.motion?.videos[0]).toMatchObject({
      template: "lore",
      config: { theme: "pixel", opener: "In this game…" }
    });
  });

  it("needs a Groq key before it can generate", async () => {
    const result = await viralReel.execute("create_video", { request: REQUEST }, {});
    expect(result).toEqual({ success: false, error: "Content generation is not configured on the server." });
  });

  it("speaks the reel narration with Fish Audio when a Fish key is configured", async () => {
    const fetchMock = groqAndFish();
    vi.stubGlobal("fetch", fetchMock);

    const result = await viralReel.execute("create_video", { request: REQUEST }, { groqApiKey: "key", fishApiKey: "fish-key" });

    expect(result.success).toBe(true);
    const data = result.data as {
      motion?: { voice?: { provider?: string; lines: Array<{ at: number; text: string; audio: string }> } };
    };
    expect(data.motion?.voice?.provider).toBe("fish");
    expect(data.motion?.voice?.lines.map((line) => [line.at, line.text])).toEqual([
      [0.32, "In this town, every shop closes at six."],
      [3.0, "Huss. Huss. Huss."],
      [5.06, "One door stayed open."],
      [10.72, "120 regulars every week."],
      [14.1, "Come say hi."],
      [15.12, "Moonlight Bakery"]
    ]);
    expect(data.motion?.voice?.lines.every((line) => line.audio === "data:audio/mpeg;base64,AQID")).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(7);
    const fishCall = fetchMock.mock.calls.find(([url]) => String(url).includes("api.fish.audio")) as [string, RequestInit];
    expect(fishCall[1].headers).toMatchObject({ Authorization: "Bearer fish-key" });
  });

  it("notes how to turn on the voiceover when no Fish key is configured", async () => {
    vi.stubEnv("FISH_API_KEY", "");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        groqReply(voicedReply)
      )
    );
    const result = await viralReel.execute("create_video", { request: REQUEST }, { groqApiKey: "key" });
    expect(result.success).toBe(true);
    const data = result.data as { motion?: { voice?: unknown; notes?: string[] } };
    expect(data.motion?.voice).toBeUndefined();
    expect(data.motion?.notes?.join(" ")).toMatch(/Fish Audio key in Settings/);
  });

  it("keeps the reel when Fish Audio rejects the key", async () => {
    vi.stubGlobal(
      "fetch",
      groqAndFish(() => new Response(JSON.stringify({ message: "Invalid Token" }), { status: 401, headers: { "content-type": "application/json" } }))
    );
    const result = await viralReel.execute("create_video", { request: REQUEST }, { groqApiKey: "key", fishApiKey: "bad" });
    expect(result.success).toBe(true);
    const data = result.data as { kind?: string; motion?: { voice?: unknown; notes?: string[] } };
    expect(data.kind).toBe("motion");
    expect(data.motion?.voice).toBeUndefined();
    expect(data.motion?.notes?.join(" ")).toMatch(/Voiceover skipped: Fish Audio rejected the API key/);
  });

  it("replaces a stale voiceover note when an edit gets a fresh voice", async () => {
    const current = {
      videos: [{ template: "lore", config: { ...reelConfig, theme: "town", opener: "In this town…" } }],
      assets_to_fetch: [],
      caption: "One door stayed open.",
      sources: [],
      notes: ["Voiceover is off: add FISH_API_KEY on the server to hear the narrator."],
      voice: {
        provider: "fish",
        voiceId: "voice-1",
        model: "s3-pro-free",
        lines: [{ at: 0.32, text: "An old opening line.", audio: "data:audio/mpeg;base64,AAAA" }]
      }
    };
    const fetchMock = groqAndFish();
    vi.stubGlobal("fetch", fetchMock);

    const result = await viralReel.execute(
      "edit_video",
      { instruction: "Make the opening line grabby", motion: current },
      { groqApiKey: "key", fishApiKey: "fish-key" }
    );

    expect(result.success).toBe(true);
    const data = result.data as { motion?: { voice?: { lines: Array<{ text: string }> }; notes?: string[] } };
    expect(data.motion?.voice?.lines[0].text).toBe("In this town, every shop closes at six.");
    expect(data.motion?.notes?.join(" ")).not.toMatch(/Voiceover is off/);
    const groqCall = fetchMock.mock.calls.find(([url]) => String(url).includes("api.groq.com")) as [string, RequestInit];
    expect(String(groqCall[1].body)).not.toContain("data:audio/mpeg");
  });
});
