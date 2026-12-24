import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_FISH_MODEL,
  DEFAULT_FISH_VOICE_ID,
  FISH_TTS_URL,
  VoiceError,
  synthesizeVoice
} from "./motion-voice.js";

function audioReply(bytes = [1, 2, 3, 4]): Response {
  return new Response(new Uint8Array(bytes), { status: 200, headers: { "content-type": "audio/mpeg" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("synthesizeVoice", () => {
  it("speaks every script line with Fish Audio and returns timed data URLs", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => audioReply());
    vi.stubGlobal("fetch", fetchMock);

    const voice = await synthesizeVoice(
      [
        { at: 5.06, text: "Except one site. Watch free." },
        { at: 0.32, text: "In this town, every season hides behind a paywall." }
      ],
      { fishApiKey: "fish-key" }
    );

    expect(voice.provider).toBe("fish");
    expect(voice.voiceId).toBe(DEFAULT_FISH_VOICE_ID);
    expect(voice.model).toBe(DEFAULT_FISH_MODEL);
    expect(voice.lines).toEqual([
      { at: 0.32, text: "In this town, every season hides behind a paywall.", audio: "data:audio/mpeg;base64,AQIDBA==" },
      { at: 5.06, text: "Except one site. Watch free.", audio: "data:audio/mpeg;base64,AQIDBA==" }
    ]);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(FISH_TTS_URL);
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer fish-key",
      "Content-Type": "application/json",
      model: DEFAULT_FISH_MODEL
    });
    const sent = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(sent.text).toBe("In this town, every season hides behind a paywall.");
    expect(sent).toMatchObject({ reference_id: DEFAULT_FISH_VOICE_ID, format: "mp3", mp3_bitrate: 64 });
  });

  it("needs a Fish API key before it can speak", async () => {
    vi.stubEnv("FISH_API_KEY", "");
    const error = await synthesizeVoice([{ at: 0.3, text: "Hi." }]).catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(VoiceError);
    expect((error as Error).message).toMatch(/Fish Audio key in Settings/);
  });

  it("reports a rejected Fish Audio key clearly", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: "Invalid Token" }), { status: 401, headers: { "content-type": "application/json" } })
      )
    );
    const error = await synthesizeVoice([{ at: 0.3, text: "Hi." }], { fishApiKey: "bad" }).catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(VoiceError);
    expect((error as Error).message).toMatch(/rejected the API key/);
  });

  it("retries once when Fish Audio is busy", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("busy", { status: 429 }))
      .mockResolvedValueOnce(audioReply([9]));
    vi.stubGlobal("fetch", fetchMock);
    const voice = await synthesizeVoice([{ at: 0.3, text: "Hi." }], { fishApiKey: "fish-key" });
    expect(voice.lines[0].audio).toBe("data:audio/mpeg;base64,CQ==");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("rejects a response that is not audio", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("{\"ok\":true}", { status: 200, headers: { "content-type": "application/json" } }))
    );
    const error = await synthesizeVoice([{ at: 0.3, text: "Hi." }], { fishApiKey: "fish-key" }).catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(VoiceError);
    expect((error as Error).message).toMatch(/did not return audio/);
  });
});
