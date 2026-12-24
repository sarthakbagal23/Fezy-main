import {
  CLIP_LIMITS,
  formatTimestamp,
  type ClipCandidate,
  type ClipCategory,
  type ClipMoment,
  type ClipRerank,
  type ClipWindow,
  type ClipWindowScore,
  type ClipWord
} from "@muse/shared";

/**
 * Highlight detection, adapted from richy's detect.py for uploaded videos
 * (no chat replay): every second gets a score from the model's read of the
 * transcript and from sudden loudness, the best peaks become candidates, a
 * second model pass picks clean edges and a title, and the edges are moved to
 * pauses in speech so clips never start mid-word.
 */

/** Windows quieter than this are scored 0 without asking the model. */
const MIN_WINDOW_WORDS = 6;
/** Signal weights once chat is gone (richy: llm 0.4, energy 0.15, renormalised). */
const WEIGHT_LLM = 0.73;
const WEIGHT_ENERGY = 0.27;
/** Clip around a peak when the user names no length (richy: pre 25 s, post 10 s). */
const PRE_SECONDS = 25;
const POST_SECONDS = 10;
const ENERGY_BASELINE_SECONDS = 60;
const RERANK_WEIGHT = 0.6;
const SNAP_SECONDS = 2.5;
const MIN_PAUSE = 0.25;

/* ── Transcript windows ──────────────────────────────────────────────────── */

export function wordsBetween(words: ClipWord[], start: number, end: number): ClipWord[] {
  return words.filter((w) => w.start >= start && w.start < end);
}

function joinWords(words: ClipWord[]): string {
  return words
    .map((w) => w.word.trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+([,.!?;:])/g, "$1");
}

/** Back-to-back windows over the whole video; only the ones worth scoring. */
export function buildWindows(
  words: ClipWord[],
  duration: number,
  windowSeconds: number = CLIP_LIMITS.windowSeconds
): ClipWindow[] {
  const windows: ClipWindow[] = [];
  let index = 0;
  for (let start = 0; start < duration; start += windowSeconds) {
    const end = Math.min(duration, start + windowSeconds);
    const inside = wordsBetween(words, start, end);
    if (inside.length >= MIN_WINDOW_WORDS) {
      windows.push({ index, start, end, text: joinWords(inside) });
    }
    index += 1;
  }
  return windows;
}

/* ── Audio energy ────────────────────────────────────────────────────────── */

/**
 * Per-second loudness (dB) → per-second spike score 0–1. Each second is
 * compared with the minute before it, so a loud video doesn't score high
 * everywhere — only sudden jumps (yelling, laughter, explosions) count.
 */
export function energySpikes(levels: number[], baselineSeconds = ENERGY_BASELINE_SECONDS): number[] {
  const out = new Array<number>(levels.length).fill(0);
  for (let t = 0; t < levels.length; t++) {
    const from = Math.max(0, t - baselineSeconds);
    const window = levels.slice(from, Math.max(from, t - 1));
    if (window.length < 10) continue;
    const mean = window.reduce((a, b) => a + b, 0) / window.length;
    const variance = window.reduce((a, b) => a + (b - mean) ** 2, 0) / window.length;
    const std = Math.max(Math.sqrt(variance), 1.5);
    const z = (levels[t] - mean) / std;
    const jump = levels[t] - mean;
    // A spike needs both: unusual for this video, and actually louder.
    out[t] = jump < 4 ? 0 : Math.min(1, Math.max(0, (z - 1) / 3));
  }
  return out;
}

/* ── Candidates ──────────────────────────────────────────────────────────── */

export type ClipOptions = {
  count: number;
  /** Target length in seconds, or null for the auto range. */
  length: number | null;
  duration: number;
};

export function clipBounds(peak: number, options: ClipOptions): { start: number; end: number } {
  const pre = options.length ? options.length * 0.7 : PRE_SECONDS;
  const post = options.length ? options.length * 0.3 : POST_SECONDS;
  let start = peak - pre;
  let end = peak + post;
  if (start < 0) {
    end = Math.min(options.duration, end - start);
    start = 0;
  }
  if (end > options.duration) {
    start = Math.max(0, start - (end - options.duration));
    end = options.duration;
  }
  return { start, end };
}

function overlaps(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  return a.start < b.end && b.start < a.end;
}

/**
 * Combines the model's window scores with loudness spikes and returns the best
 * non-overlapping peaks, strongest first (count × 2.5 of them, for reranking).
 */
export function pickCandidates(
  scores: ClipWindowScore[],
  spikes: number[],
  words: ClipWord[],
  options: ClipOptions
): ClipCandidate[] {
  type Peak = { peak: number; score: number };
  const peaks: Peak[] = [];
  const spikeNear = (t: number) => {
    let best = 0;
    for (let s = Math.max(0, Math.floor(t) - 5); s <= Math.min(spikes.length - 1, Math.floor(t) + 5); s++) {
      best = Math.max(best, spikes[s] ?? 0);
    }
    return best;
  };

  for (const s of scores) {
    const llm = Math.min(10, Math.max(0, s.score)) / 10;
    peaks.push({ peak: s.peak, score: 10 * (WEIGHT_LLM * llm + WEIGHT_ENERGY * spikeNear(s.peak)) });
  }

  // Loud moments the model didn't flag (a scream with no words) still count.
  const scoredWindow = (t: number) => scores.find((s) => Math.abs(s.peak - t) < CLIP_LIMITS.windowSeconds);
  for (let t = 0; t < spikes.length; t++) {
    if (spikes[t] >= 0.6 && !scoredWindow(t)) {
      peaks.push({ peak: t, score: 10 * WEIGHT_ENERGY * spikes[t] });
    }
  }

  peaks.sort((a, b) => b.score - a.score);
  const wanted = Math.ceil(options.count * 2.5);
  const picked: Array<Peak & { start: number; end: number }> = [];
  for (const p of peaks) {
    if (picked.length >= wanted) break;
    const bounds = clipBounds(p.peak, options);
    if (picked.some((q) => overlaps(q, bounds))) continue;
    picked.push({ ...p, ...bounds });
  }

  return picked.map((p, id) => ({
    id,
    start: round(p.start),
    end: round(p.end),
    peak: round(p.peak),
    signalScore: round(p.score),
    context: transcriptWithMarkers(words, p.start - 40, p.end + 20)
  }));
}

/** "[1:23] so then he jumps [1:28] and misses" — markers every ~5 s. */
export function transcriptWithMarkers(words: ClipWord[], from: number, to: number): string {
  const inside = wordsBetween(words, Math.max(0, from), to);
  let out = "";
  let lastMark = -Infinity;
  for (const w of inside) {
    if (w.start - lastMark >= 5) {
      out += `${out ? " " : ""}[${formatTimestamp(w.start)}]`;
      lastMark = w.start;
    }
    out += ` ${w.word.trim()}`;
  }
  return out.trim().slice(0, 4000);
}

/* ── Final moments ───────────────────────────────────────────────────────── */

/** Moves a clip's edges to the nearest pause so it never cuts mid-sentence. */
export function snapToPauses(
  start: number,
  end: number,
  words: ClipWord[]
): { start: number; end: number } {
  const gapsBefore: number[] = [];
  const gapsAfter: number[] = [];
  for (let i = 0; i < words.length; i++) {
    const prevEnd = i > 0 ? words[i - 1].end : 0;
    const gap = words[i].start - prevEnd;
    if (gap >= MIN_PAUSE) gapsBefore.push(words[i].start - Math.min(0.15, gap / 2));
    const next = words[i + 1];
    if (!next || next.start - words[i].end >= MIN_PAUSE) {
      gapsAfter.push(words[i].end + Math.min(0.25, next ? (next.start - words[i].end) / 2 : 0.25));
    }
  }
  const nearest = (list: number[], t: number) => {
    let best: number | null = null;
    for (const v of list) {
      if (Math.abs(v - t) <= SNAP_SECONDS && (best === null || Math.abs(v - t) < Math.abs(best - t))) best = v;
    }
    return best ?? t;
  };
  const s = Math.max(0, nearest(gapsBefore, start));
  const e = nearest(gapsAfter, end);
  return e - s >= CLIP_LIMITS.minLength ? { start: round(s), end: round(e) } : { start, end };
}

const CATEGORIES: ClipCategory[] = ["funny", "hype", "shocking", "wholesome", "informative", "other"];

export function toCategory(value: unknown): ClipCategory {
  return CATEGORIES.includes(value as ClipCategory) ? (value as ClipCategory) : "other";
}

/**
 * Merges the rerank verdicts into the candidates and returns the final clips,
 * best first. Model-picked edges are trusted only inside the candidate's
 * context and within the allowed length.
 */
export function finalizeMoments(
  candidates: ClipCandidate[],
  reranks: ClipRerank[],
  words: ClipWord[],
  options: ClipOptions
): ClipMoment[] {
  const minLen = options.length ? Math.max(CLIP_LIMITS.minLength, options.length * 0.7) : CLIP_LIMITS.autoMin;
  const maxLen = options.length ? Math.min(CLIP_LIMITS.maxLength, options.length * 1.3) : CLIP_LIMITS.autoMax;

  const scored = candidates.map((c) => {
    const r = reranks.find((x) => x.id === c.id);
    let start = c.start;
    let end = c.end;
    if (r && Number.isFinite(r.start) && Number.isFinite(r.end)) {
      const s = Math.max(0, c.start - 40, r.start);
      const e = Math.min(options.duration, c.end + 20, r.end);
      if (e - s >= minLen && e - s <= maxLen && s <= c.peak + 2 && e >= c.peak - 2) {
        start = s;
        end = e;
      }
    }
    const snapped = snapToPauses(start, end, words);
    const score = r ? RERANK_WEIGHT * r.score + (1 - RERANK_WEIGHT) * c.signalScore : c.signalScore;
    return {
      keep: r ? r.keep : true,
      start: snapped.start,
      end: snapped.end,
      peak: c.peak,
      score: round(score),
      title: r?.title?.trim() || fallbackTitle(words, c.peak),
      category: r ? toCategory(r.category) : ("other" as ClipCategory),
      reason: r?.reason?.trim() ?? ""
    };
  });

  const kept = scored.filter((m) => m.keep).sort((a, b) => b.score - a.score);
  // If the reranker was strict, top up with its best rejects rather than return nothing.
  const pool = kept.length >= options.count ? kept : [...kept, ...scored.filter((m) => !m.keep).sort((a, b) => b.score - a.score)];

  const out: ClipMoment[] = [];
  for (const m of pool) {
    if (out.length >= options.count) break;
    if (out.some((o) => overlaps(o, m))) continue;
    const { keep: _keep, ...moment } = m;
    out.push({ ...moment, rank: out.length + 1 });
  }
  return out;
}

function fallbackTitle(words: ClipWord[], peak: number): string {
  const text = joinWords(wordsBetween(words, peak - 4, peak + 2));
  const short = text.split(" ").slice(0, 6).join(" ");
  return short ? `"${short}…"` : `Moment at ${formatTimestamp(peak)}`;
}

/* ── Captions ────────────────────────────────────────────────────────────── */

export type CaptionGroup = { start: number; end: number; words: ClipWord[] };

/**
 * Words → on-screen caption groups: up to 3 words / 14 characters at a time,
 * breaking early at punctuation or a pause. Times are relative to `offset`.
 */
export function captionGroups(
  words: ClipWord[],
  offset: number,
  { maxWords = 3, maxChars = 14 }: { maxWords?: number; maxChars?: number } = {}
): CaptionGroup[] {
  const groups: CaptionGroup[] = [];
  let current: ClipWord[] = [];
  const flush = () => {
    if (current.length) groups.push({ start: current[0].start, end: current[current.length - 1].end, words: current });
    current = [];
  };
  for (const raw of words) {
    const word = { word: raw.word.trim(), start: raw.start - offset, end: raw.end - offset };
    if (!word.word) continue;
    const prev = current[current.length - 1];
    const chars = current.reduce((n, w) => n + w.word.length + 1, 0) + word.word.length;
    if (current.length >= maxWords || (current.length > 0 && chars > maxChars) || (prev && word.start - prev.end > 0.6)) {
      flush();
    }
    current.push(word);
    if (/[.!?,;:]$/.test(word.word)) flush();
  }
  flush();
  // Hold each group until the next one starts (short gaps only).
  for (let i = 0; i < groups.length - 1; i++) {
    const gap = groups[i + 1].start - groups[i].end;
    if (gap > 0 && gap < 0.8) groups[i].end = groups[i + 1].start;
  }
  if (groups.length) groups[groups.length - 1].end += 0.3;
  return groups;
}

/* ── Emoji pop-ups ───────────────────────────────────────────────────────── */

const EMOJI_TRIGGERS: Array<{ emoji: string; words: string[] }> = [
  { emoji: "😂", words: ["lol", "lmao", "haha", "hahaha", "funny", "hilarious", "lmfao"] },
  { emoji: "🔥", words: ["insane", "fire", "crazy", "sick", "huge", "massive"] },
  { emoji: "😱", words: ["oh my god", "omg", "no way", "what the", "holy"] },
  { emoji: "💀", words: ["dead", "dying", "died", "rip", "bruh"] },
  { emoji: "💰", words: ["money", "million", "rich", "bucks", "paid", "dollars"] },
  { emoji: "🏆", words: ["let's go", "lets go", "clutch", "won", "winner", "goat"] },
  { emoji: "❤️", words: ["love", "beautiful", "cute", "thank you"] },
  { emoji: "😤", words: ["angry", "mad", "rage", "annoying"] },
  { emoji: "🤯", words: ["mind blown", "unbelievable", "genius", "wild"] },
  { emoji: "👀", words: ["look", "watch this", "wait"] }
];

export type EmojiPop = { emoji: string; at: number };

/** Up to 5 emoji per clip, at least 2.5 s apart, on trigger words. Times relative to `offset`. */
export function emojiPops(words: ClipWord[], offset: number, max = 5): EmojiPop[] {
  const pops: EmojiPop[] = [];
  const clean = words.map((w) => ({ ...w, text: w.word.toLowerCase().replace(/[^a-z0-9' ]/g, "").trim() }));
  for (let i = 0; i < clean.length && pops.length < max; i++) {
    const one = clean[i].text;
    const two = `${one} ${clean[i + 1]?.text ?? ""}`.trim();
    const three = `${two} ${clean[i + 2]?.text ?? ""}`.trim();
    const hit = EMOJI_TRIGGERS.find(
      (t) => t.words.includes(three) || t.words.includes(two) || t.words.includes(one)
    );
    if (!hit) continue;
    const at = clean[i].start - offset;
    if (at < 0.6) continue;
    if (pops.some((p) => Math.abs(p.at - at) < 2.5)) continue;
    pops.push({ emoji: hit.emoji, at });
  }
  return pops;
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
