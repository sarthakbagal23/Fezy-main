import {
  CLIP_LIMITS,
  type ClipCandidate,
  type ClipRerank,
  type ClipWindow,
  type ClipWindowScore,
  type ClipWord
} from "@muse/shared";
import { getUserGroqApiKey } from "../agent-credentials";
import { getSupabaseServiceClient } from "../supabase";
import { toCategory } from "./detect";

/**
 * Server half of Clipping: transcription and the two model passes. Every call
 * is tied to a Clipping task the user started from chat (the task is what
 * counts against their action budget), so these routes can't be used as a
 * free transcription API.
 */

const GROQ = "https://api.groq.com/openai/v1";
const TRANSCRIBE_MODEL = process.env.GROQ_TRANSCRIBE_MODEL ?? "whisper-large-v3-turbo";
const SCORE_MODEL = process.env.GROQ_MODEL ?? "openai/gpt-oss-120b";
/** A job may keep calling these routes for this long after it was started. */
const JOB_TTL_MS = 6 * 60 * 60 * 1000;

export class ClipApiError extends Error {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message);
  }
}

/** Throws unless `jobId` is a recent Clipping task created by this user. */
export async function assertClipJob(userId: string, jobId: unknown): Promise<void> {
  if (typeof jobId !== "string" || !/^[0-9a-f-]{36}$/i.test(jobId)) {
    throw new ClipApiError("Missing clip job.", 400);
  }
  const { data, error } = await getSupabaseServiceClient()
    .from("tasks")
    .select("id, created_by, skill, created_at")
    .eq("id", jobId)
    .maybeSingle<{ id: string; created_by: string | null; skill: string; created_at: string }>();
  if (error) throw new ClipApiError("Couldn't check the clip job.", 500);
  if (!data || data.created_by !== userId || data.skill !== "stream-clipper") {
    throw new ClipApiError("That clip job isn't yours.", 403);
  }
  if (Date.now() - Date.parse(data.created_at) > JOB_TTL_MS) {
    throw new ClipApiError("This clip job expired. Ask Fezy to clip it again.", 410);
  }
}

export async function groqKeyFor(userId: string): Promise<string> {
  const personal = await getUserGroqApiKey(getSupabaseServiceClient(), userId);
  const key = personal ?? process.env.GROQ_API_KEY;
  if (!key) throw new ClipApiError("Clipping isn't set up on this server (no Groq key).", 503);
  return key;
}

async function groqError(response: Response, what: string): Promise<never> {
  if (response.status === 429) {
    throw new ClipApiError("Fezy is busy right now. Give it a minute and try again.", 429);
  }
  const detail = await response.text().catch(() => "");
  console.error(`Groq ${what} failed`, response.status, detail.slice(0, 300));
  throw new ClipApiError(`Couldn't ${what} (${response.status}).`, 502);
}

/* ── Transcription ───────────────────────────────────────────────────────── */

type VerboseTranscript = {
  words?: Array<{ word?: string; start?: number; end?: number }>;
  segments?: Array<{ text?: string; start?: number; end?: number }>;
};

/** One audio chunk → words, shifted by `offset` seconds into the video. */
export async function transcribeChunk(audio: Blob, offset: number, key: string): Promise<ClipWord[]> {
  const form = new FormData();
  form.append("file", audio, "chunk.mp3");
  form.append("model", TRANSCRIBE_MODEL);
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "word");
  form.append("timestamp_granularities[]", "segment");
  form.append("temperature", "0");

  const response = await fetch(`${GROQ}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form
  });
  if (!response.ok) await groqError(response, "transcribe the audio");

  const payload = (await response.json()) as VerboseTranscript;
  const words = (payload.words ?? [])
    .filter((w) => typeof w.word === "string" && typeof w.start === "number" && typeof w.end === "number")
    .map((w) => ({
      word: (w.word as string).trim(),
      start: round((w.start as number) + offset),
      end: round((w.end as number) + offset)
    }))
    .filter((w) => w.word);

  // Whisper's word list drops punctuation; borrow it back from the segments so
  // captions can break at sentence ends.
  return punctuate(words, payload.segments ?? [], offset);
}

function punctuate(
  words: ClipWord[],
  segments: NonNullable<VerboseTranscript["segments"]>,
  offset: number
): ClipWord[] {
  for (const seg of segments) {
    if (typeof seg.end !== "number" || typeof seg.text !== "string") continue;
    const mark = seg.text.trim().match(/[.!?,]$/)?.[0];
    if (!mark) continue;
    const end = seg.end + offset;
    let last: ClipWord | undefined;
    for (const w of words) if (w.end <= end + 0.05) last = w;
    if (last && !/[.!?,]$/.test(last.word)) last.word += mark;
  }
  return words;
}

/* ── Model passes ────────────────────────────────────────────────────────── */

type Message = { role: "system" | "user"; content: string };

async function completeJson(messages: Message[], schema: unknown, key: string, what: string): Promise<unknown> {
  const response = await fetch(`${GROQ}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: SCORE_MODEL,
      response_format: { type: "json_schema", json_schema: schema },
      reasoning_effort: "low",
      temperature: 0.2,
      max_completion_tokens: 4000,
      messages
    })
  });
  if (!response.ok) await groqError(response, what);
  const payload = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  try {
    return JSON.parse(payload.choices?.[0]?.message?.content ?? "{}");
  } catch {
    throw new ClipApiError(`Couldn't ${what} (bad model output).`, 502);
  }
}

const CATEGORY_ENUM = ["funny", "hype", "shocking", "wholesome", "informative", "other"];

const SCORE_SCHEMA = {
  name: "clip_window_scores",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      windows: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            index: { type: "integer" },
            score: { type: "number" },
            peak: { type: "number" },
            category: { type: "string", enum: CATEGORY_ENUM },
            reason: { type: "string" }
          },
          required: ["index", "score", "peak", "category", "reason"]
        }
      }
    },
    required: ["windows"]
  }
};

function focusLine(focus: string): string {
  return focus
    ? `\nThe creator specifically wants: "${focus}". Score windows that match this higher and ones that don't lower.`
    : "";
}

/**
 * Scores back-to-back 30 s transcript windows 0–10 for how well each would
 * work as a standalone short, and names the second where it lands.
 */
export async function scoreWindows(
  windows: ClipWindow[],
  focus: string,
  key: string
): Promise<ClipWindowScore[]> {
  const list = windows
    .map((w) => `#${w.index} [${Math.round(w.start)}s–${Math.round(w.end)}s] ${w.text.slice(0, 900)}`)
    .join("\n\n");
  const result = (await completeJson(
    [
      {
        role: "system",
        content:
          "You find clip-worthy moments in a transcript of a stream or long video. For EVERY window, give a score 0-10 for how well it would work as a standalone vertical short (funny, shocking, hype, a great line, a strong reaction, a clear payoff). Most windows are ordinary: 0-3. Reserve 7+ for moments people would actually share. `peak` is the second (absolute, inside the window) where the moment lands. `reason` is one short line." +
          focusLine(focus)
      },
      { role: "user", content: list }
    ],
    SCORE_SCHEMA,
    key,
    "score the moments"
  )) as { windows?: Array<Record<string, unknown>> };

  const byIndex = new Map(windows.map((w) => [w.index, w]));
  return (result.windows ?? []).flatMap((raw) => {
    const w = byIndex.get(Number(raw.index));
    if (!w) return [];
    const peak = Number(raw.peak);
    return [
      {
        index: w.index,
        score: clamp(Number(raw.score) || 0, 0, 10),
        peak: Number.isFinite(peak) && peak >= w.start && peak <= w.end ? peak : (w.start + w.end) / 2,
        category: toCategory(raw.category),
        reason: String(raw.reason ?? "").slice(0, 200)
      }
    ];
  });
}

const RERANK_SCHEMA = {
  name: "clip_rerank",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      clips: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            id: { type: "integer" },
            keep: { type: "boolean" },
            score: { type: "number" },
            start: { type: "number" },
            end: { type: "number" },
            title: { type: "string" },
            category: { type: "string", enum: CATEGORY_ENUM },
            reason: { type: "string" }
          },
          required: ["id", "keep", "score", "start", "end", "title", "category", "reason"]
        }
      }
    },
    required: ["clips"]
  }
};

/**
 * Second pass over the best candidates, side by side with context: is it a
 * standalone short, where exactly should it start (before the setup) and end
 * (right after the payoff), and what's the hook title.
 */
export async function rerankCandidates(
  candidates: ClipCandidate[],
  options: { focus: string; length: number | null },
  key: string
): Promise<ClipRerank[]> {
  const target = options.length
    ? `about ${options.length} seconds`
    : `${CLIP_LIMITS.autoMin}-${CLIP_LIMITS.autoMax} seconds (20-40 is ideal)`;
  const list = candidates
    .map(
      (c) =>
        `CANDIDATE ${c.id} — suggested ${fmt(c.start)} to ${fmt(c.end)}, peak at ${fmt(c.peak)}, signal ${c.signalScore.toFixed(1)}/10\n${c.context}`
    )
    .join("\n\n---\n\n");

  const result = (await completeJson(
    [
      {
        role: "system",
        content:
          `You are a short-form video editor picking clips from a stream. Judge each candidate on whether it works as a standalone vertical short for someone who never saw the stream. keep=false for filler, inside jokes with no payoff, or moments that need too much context. score 0-10. Choose start just before the setup and end right after the payoff/reaction, as absolute seconds (the [m:ss] markers give the timeline); clip length ${target}. title: a punchy hook under 40 characters in the creator's voice, no quotes or hashtags, at most one emoji. reason: one short line.` +
          focusLine(options.focus)
      },
      { role: "user", content: list }
    ],
    RERANK_SCHEMA,
    key,
    "pick the best clips"
  )) as { clips?: Array<Record<string, unknown>> };

  const ids = new Set(candidates.map((c) => c.id));
  return (result.clips ?? []).flatMap((raw) => {
    const id = Number(raw.id);
    if (!ids.has(id)) return [];
    return [
      {
        id,
        keep: raw.keep !== false,
        score: clamp(Number(raw.score) || 0, 0, 10),
        start: Number(raw.start),
        end: Number(raw.end),
        title: String(raw.title ?? "").replace(/^["']|["']$/g, "").slice(0, 60),
        category: toCategory(raw.category),
        reason: String(raw.reason ?? "").slice(0, 200)
      }
    ];
  });
}

function fmt(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}
