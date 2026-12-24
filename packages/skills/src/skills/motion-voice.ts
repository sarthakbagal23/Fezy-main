/**
 * Fish Audio voiceover for Viral AI Animated Reels.
 *
 * The copywriter returns timed script lines; this module turns each line into
 * a short MP3 clip and returns them as data URLs. The preview and the browser
 * export play the clips over the template soundtrack, so no server mixing or
 * file storage is needed.
 */
import type { MotionVoice, MotionVoiceLine } from "@muse/shared";

export type VoiceScriptLine = { at: number; text: string };

export type FishVoiceOptions = {
  fishApiKey?: string;
  fishVoiceId?: string;
  fishModel?: string;
};

export const FISH_TTS_URL = "https://api.fish.audio/v1/tts";
/** The deadpan "huss huss" narrator from the In This Town reels. */
export const DEFAULT_FISH_VOICE_ID = "6eb2ba32c27f4b7fbe149036cc973097";
/** Free Fish Audio tier model for development; override with FISH_MODEL. */
export const DEFAULT_FISH_MODEL = "s3-pro-free";

const MAX_LINES = 12;
const MAX_AUDIO_CHARS = 400_000;

export class VoiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VoiceError";
  }
}

function fishMessage(status: number): string {
  if (status === 401) return "Fish Audio rejected the API key. Check the Fish Audio key in Settings or FISH_API_KEY.";
  if (status === 402) return "Fish Audio has no credit for this voice model. Set FISH_MODEL=s3-pro-free.";
  if (status === 403) return "The Fish Audio key lacks the tts:write permission.";
  if (status === 400) return "Fish Audio could not use that voice. Check FISH_VOICE_ID.";
  if (status === 429) return "Fish Audio is busy right now. Try again in a moment.";
  return `Fish Audio could not make the voiceover (${status}).`;
}

async function speak(text: string, key: string, voiceId: string, model: string, url: string): Promise<string> {
  for (let attempt = 0; ; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          model
        },
        body: JSON.stringify({
          text,
          reference_id: voiceId,
          format: "mp3",
          mp3_bitrate: 64,
          sample_rate: 44100
        })
      });
    } catch {
      if (attempt < 1) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        continue;
      }
      throw new VoiceError("Couldn't reach Fish Audio. Check the connection and try again.");
    }

    if (response.ok) {
      const type = (response.headers.get("content-type") ?? "").toLowerCase();
      if (type.includes("json") || type.startsWith("text/")) {
        throw new VoiceError("Fish Audio did not return audio. Check FISH_VOICE_ID and FISH_MODEL.");
      }
      const buffer = Buffer.from(await response.arrayBuffer());
      if (!buffer.length) throw new VoiceError("Fish Audio returned empty audio.");
      const audio = `data:audio/mpeg;base64,${buffer.toString("base64")}`;
      if (audio.length > MAX_AUDIO_CHARS) throw new VoiceError("The voiceover clip is too large to store.");
      return audio;
    }

    if (attempt < 1 && (response.status === 429 || response.status >= 500)) {
      await new Promise((resolve) => setTimeout(resolve, 900));
      continue;
    }
    throw new VoiceError(fishMessage(response.status));
  }
}

async function mapLimit<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await run(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/**
 * Speaks each timed script line with Fish Audio. Throws VoiceError with a
 * short user-facing reason when the key, model, or network fails.
 */
export async function synthesizeVoice(lines: VoiceScriptLine[], options: FishVoiceOptions = {}): Promise<MotionVoice> {
  const key = options.fishApiKey ?? process.env.FISH_API_KEY;
  if (!key) throw new VoiceError("Add a Fish Audio key in Settings to turn on the voiceover.");
  const voiceId = options.fishVoiceId ?? process.env.FISH_VOICE_ID ?? DEFAULT_FISH_VOICE_ID;
  const model = options.fishModel ?? process.env.FISH_MODEL ?? DEFAULT_FISH_MODEL;
  const url = process.env.FISH_TTS_URL || FISH_TTS_URL;

  const script = lines
    .map((line) => ({
      at: Math.round(Math.max(0, Number(line.at) || 0) * 100) / 100,
      text: String(line.text ?? "").replace(/\s+/g, " ").trim()
    }))
    .filter((line) => line.text.length > 0)
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_LINES);
  if (!script.length) throw new VoiceError("There is no narration to speak.");

  // Two at a time: fast enough for nine short lines, gentle on Fish Audio's
  // concurrency limit.
  const voiced = await mapLimit(script, 2, async (line): Promise<MotionVoiceLine> => ({
    at: line.at,
    text: line.text,
    audio: await speak(line.text, key, voiceId, model, url)
  }));
  return { provider: "fish", voiceId, model, lines: voiced };
}
