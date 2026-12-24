"use client";

import type { ClipJobRequest, ClipMoment, ClipWord } from "@muse/shared";
import type { ClipStage } from "./pipeline";
import type { RenderedClip } from "./render";

/**
 * Clip jobs live outside React: a job keeps running while the chat re-renders
 * or the card scrolls away, and its state is read back by key. The chosen
 * moments (plus just the words inside them) are also saved, so after a reload
 * dropping the same file again re-renders without re-analysing it.
 */

export type ClipJobState =
  | { status: "waiting" }
  /** Video chosen; the user is picking a layout before anything is sent. */
  | { status: "setup"; file: File }
  | { status: "working"; fileName: string; stage: WorkStage; clips: ClipOutput[] }
  | { status: "done"; fileName: string; clips: ClipOutput[] }
  | { status: "error"; fileName?: string; message: string };

export type WorkStage = ClipStage | { stage: "cutting"; index: number; total: number; progress: number };

export type ClipOutput = { moment: ClipMoment; rendered?: RenderedClip; error?: string };

type Listener = () => void;

const states = new Map<string, ClipJobState>();
const listeners = new Map<string, Set<Listener>>();

const WAITING: ClipJobState = { status: "waiting" };

/** Same object until the job changes, as useSyncExternalStore needs. */
export function getJobState(key: string): ClipJobState {
  return states.get(key) ?? WAITING;
}

export function setJobState(key: string, state: ClipJobState): void {
  states.set(key, state);
  listeners.get(key)?.forEach((fn) => fn());
}

export function subscribeJob(key: string, fn: Listener): () => void {
  const set = listeners.get(key) ?? new Set<Listener>();
  set.add(fn);
  listeners.set(key, set);
  return () => set.delete(fn);
}

/* ── Saved analysis ──────────────────────────────────────────────────────── */

type Saved = { file: string; moments: ClipMoment[]; words: ClipWord[] };
const SAVED_PREFIX = "fezy:clips:";

function fileKey(file: File): string {
  return `${file.name}:${file.size}`;
}

export function saveAnalysis(key: string, file: File, moments: ClipMoment[], words: ClipWord[]): void {
  try {
    const kept = words.filter((w) => moments.some((m) => w.start >= m.start - 1 && w.start <= m.end + 1));
    const value: Saved = { file: fileKey(file), moments, words: kept };
    localStorage.setItem(SAVED_PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: re-analysing later is the only cost.
  }
}

export function loadAnalysis(key: string, file: File): { moments: ClipMoment[]; words: ClipWord[] } | null {
  try {
    const raw = localStorage.getItem(SAVED_PREFIX + key);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Saved;
    return saved.file === fileKey(file) ? { moments: saved.moments, words: saved.words } : null;
  } catch {
    return null;
  }
}

export function hasSavedAnalysis(key: string): boolean {
  try {
    return localStorage.getItem(SAVED_PREFIX + key) !== null;
  } catch {
    return false;
  }
}

/* ── Drag-and-drop handoff ───────────────────────────────────────────────── */

/**
 * A video dropped on the chat itself starts a clip job; the new job's card
 * picks the file up from here instead of asking for it again.
 */
let handoff: { file: File; at: number } | null = null;

export function handOffClipFile(file: File): void {
  handoff = { file, at: Date.now() };
}

export function takeHandoffFile(): File | null {
  if (!handoff || Date.now() - handoff.at > 60_000) return null;
  const { file } = handoff;
  handoff = null;
  return file;
}

export function jobKey(job: ClipJobRequest, fallback: string): string {
  return job.jobId ?? fallback;
}

/* ── Layout choices, remembered between jobs ─────────────────────────────── */

const STYLE_KEY = "fezy:clips:style";
const CAM_KEY = "fezy:clips:cam";

export function lastStyle(): string | null {
  try {
    return localStorage.getItem(STYLE_KEY);
  } catch {
    return null;
  }
}

export function rememberStyle(style: string): void {
  try {
    localStorage.setItem(STYLE_KEY, style);
  } catch {
    // Not remembering is fine.
  }
}

export type CamRect = { x: number; y: number; w: number; h: number };

/** Streamers keep their cam in one place, so the last box is the best guess. */
export function lastCam(): CamRect | null {
  try {
    const raw = localStorage.getItem(CAM_KEY);
    const cam = raw ? (JSON.parse(raw) as CamRect) : null;
    return cam && [cam.x, cam.y, cam.w, cam.h].every((n) => typeof n === "number" && n >= 0 && n <= 1) ? cam : null;
  } catch {
    return null;
  }
}

export function rememberCam(cam: CamRect): void {
  try {
    localStorage.setItem(CAM_KEY, JSON.stringify(cam));
  } catch {
    // Not remembering is fine.
  }
}
