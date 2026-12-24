"use client";

import {
  CLIP_LIMITS,
  type ClipCandidate,
  type ClipJobRequest,
  type ClipMoment,
  type ClipRerank,
  type ClipWindowScore,
  type ClipWord
} from "@muse/shared";
import { extractAudio, type AudioChunk } from "./audio";
import { buildWindows, energySpikes, finalizeMoments, pickCandidates } from "./detect";

/**
 * Runs a clip job from the browser: read the audio, transcribe it, score it,
 * pick the moments. Rendering is separate (render.ts) so a finished analysis
 * can be re-rendered without paying for it twice.
 */

export type ClipStage =
  | { stage: "reading"; progress: number }
  | { stage: "listening"; done: number; total: number }
  | { stage: "finding"; done: number; total: number }
  | { stage: "picking" };

export type Analysis = { moments: ClipMoment[]; words: ClipWord[] };

function failure(status: number, error: string | undefined, fallback: string): Error {
  if (status === 401) return new Error("You've been signed out. Sign in again, then drop the video back in.");
  return new Error(error ?? fallback);
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw failure(response.status, payload.error, `Request failed (${response.status}).`);
  return payload;
}

/** Runs `work` over `items`, `limit` at a time, keeping order. */
async function pool<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>, onDone: () => void): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await work(items[i]);
      onDone();
    }
  });
  await Promise.all(workers);
  return results;
}

async function transcribe(
  jobId: string,
  chunks: AudioChunk[],
  onStage: (s: ClipStage) => void
): Promise<ClipWord[]> {
  let done = 0;
  onStage({ stage: "listening", done, total: chunks.length });
  const parts = await pool(
    chunks,
    3,
    async (chunk) => {
      const form = new FormData();
      form.append("jobId", jobId);
      form.append("offset", String(chunk.offset));
      form.append("audio", chunk.blob, "chunk.mp3");
      const response = await fetch("/api/clips/transcribe", { method: "POST", body: form });
      const payload = (await response.json().catch(() => ({}))) as { words?: ClipWord[]; error?: string };
      if (!response.ok) throw failure(response.status, payload.error, "Couldn't transcribe the video.");
      return payload.words ?? [];
    },
    () => onStage({ stage: "listening", done: ++done, total: chunks.length })
  );
  return parts.flat().sort((a, b) => a.start - b.start);
}

export async function analyzeVideo(
  file: File,
  duration: number,
  job: ClipJobRequest,
  onStage: (s: ClipStage) => void
): Promise<Analysis> {
  if (!job.jobId) throw new Error("This clip job is missing its id. Ask Fezy again.");

  // Hand-picked range: no detection, just the words for captions.
  if (job.mode === "range" && job.start !== undefined && job.end !== undefined) {
    const range = { start: job.start, end: Math.min(job.end, duration) };
    if (range.start >= duration) throw new Error("That start time is past the end of the video.");
    const audio = await extractAudio(file, duration, (p) => onStage({ stage: "reading", progress: p }), range);
    const words = await transcribe(job.jobId, audio.chunks, onStage);
    return {
      words,
      moments: [
        {
          rank: 1,
          start: range.start,
          end: range.end,
          peak: (range.start + range.end) / 2,
          score: 10,
          title: job.title ?? "",
          category: "other",
          reason: "Your pick"
        }
      ]
    };
  }

  const audio = await extractAudio(file, duration, (p) => onStage({ stage: "reading", progress: p }));
  const words = await transcribe(job.jobId, audio.chunks, onStage);
  if (words.length < 20) {
    throw new Error("I couldn't hear enough talking in that video to find moments. Try clipping a range by hand.");
  }

  const windows = buildWindows(words, duration);
  const batches: (typeof windows)[] = [];
  for (let i = 0; i < windows.length; i += CLIP_LIMITS.windowsPerRequest) {
    batches.push(windows.slice(i, i + CLIP_LIMITS.windowsPerRequest));
  }
  let scored = 0;
  onStage({ stage: "finding", done: 0, total: batches.length });
  const scores = (
    await pool(
      batches,
      2,
      (batch) =>
        postJson<{ scores: ClipWindowScore[] }>("/api/clips/score", {
          jobId: job.jobId,
          focus: job.focus,
          windows: batch
        }).then((r) => r.scores),
      () => onStage({ stage: "finding", done: ++scored, total: batches.length })
    )
  ).flat();

  onStage({ stage: "picking" });
  const options = { count: job.count, length: job.length, duration };
  const candidates = pickCandidates(scores, energySpikes(audio.levels), words, options);
  if (candidates.length === 0) throw new Error("Nothing in that video stood out enough to clip.");

  const groups: ClipCandidate[][] = [];
  for (let i = 0; i < candidates.length; i += CLIP_LIMITS.candidatesPerRequest) {
    groups.push(candidates.slice(i, i + CLIP_LIMITS.candidatesPerRequest));
  }
  const reranks = (
    await pool(
      groups,
      2,
      (group) =>
        postJson<{ reranks: ClipRerank[] }>("/api/clips/rerank", {
          jobId: job.jobId,
          focus: job.focus,
          length: job.length,
          candidates: group
        })
          .then((r) => r.reranks)
          // A failed rerank batch falls back to the signal scores.
          .catch(() => [] as ClipRerank[]),
      () => undefined
    )
  ).flat();

  return { words, moments: finalizeMoments(candidates, reranks, words, options) };
}
