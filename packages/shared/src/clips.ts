/**
 * Clipping — turn a recorded stream or long video into short 9:16 clips.
 *
 * The heavy work (reading the video, rendering clips) happens in the user's
 * browser; the backend only transcribes audio chunks and asks the model which
 * moments are worth clipping. These are the shapes the two sides share.
 */

/** What the chat asked for. Returned by the stream-clipper skill. */
export type ClipJobRequest = {
  kind: "clip-job";
  /** "auto" finds the best moments; "range" cuts exactly start → end. */
  mode: "auto" | "range";
  /** How many clips to aim for (auto). */
  count: number;
  /** Target clip length in seconds, or null to let each moment pick (15–55 s). */
  length: number | null;
  /** What to look for ("funny moments", "the product demo"); empty = anything clip-worthy. */
  focus: string;
  /** Range mode: seconds from the start of the video. */
  start?: number;
  end?: number;
  /** Range mode: optional title for the clip. */
  title?: string;
  /** A link the user pasted, if any — shown so they know to drop the file instead. */
  link?: string;
  /** The task that authorises this job's transcription and scoring calls. */
  jobId?: string;
  /** Layout the user asked for in chat; the card still lets them change it before cutting. */
  style?: ClipStyle;
};

/**
 * How the 9:16 frame is put together (richy's output styles):
 * - stacked:  the footage full width in the middle over a blurred copy of itself
 * - crop:     the middle of the footage, cropped to fill the frame
 * - facecam:  the streamer's webcam on top, the gameplay below
 * - gameplay: the clip on top, a muted background gameplay video below
 */
export type ClipStyle = "stacked" | "crop" | "facecam" | "gameplay";

export const CLIP_STYLES: readonly ClipStyle[] = ["stacked", "crop", "facecam", "gameplay"];

/** Reads a style from loose words ("face cam", "split screen", "subway surfers"). */
export function parseClipStyle(value: unknown): ClipStyle | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.toLowerCase();
  if (/face\s*-?cam|web\s*cam|\bcam\b|reaction/.test(v)) return "facecam";
  if (/gameplay|subway|parkour|minecraft|satisfying|background video/.test(v)) return "gameplay";
  if (/\bcrop|full\s*screen|fill|zoom(ed)?\s*in/.test(v)) return "crop";
  if (/stack|blur|default|classic|normal/.test(v)) return "stacked";
  return undefined;
}

/** One transcribed word, in seconds from the start of the video. */
export type ClipWord = { word: string; start: number; end: number };

export type ClipCategory = "funny" | "hype" | "shocking" | "wholesome" | "informative" | "other";

/** A transcript window sent to the model for scoring. */
export type ClipWindow = { index: number; start: number; end: number; text: string };

export type ClipWindowScore = {
  index: number;
  /** 0–10: how well this would work as a standalone short. */
  score: number;
  /** Seconds from the start of the video where the moment lands. */
  peak: number;
  category: ClipCategory;
  reason: string;
};

/** A candidate sent to the rerank pass, with its surrounding transcript. */
export type ClipCandidate = {
  id: number;
  start: number;
  end: number;
  peak: number;
  signalScore: number;
  /** Transcript of the candidate plus context, with [m:ss] markers. */
  context: string;
};

export type ClipRerank = {
  id: number;
  keep: boolean;
  score: number;
  start: number;
  end: number;
  title: string;
  category: ClipCategory;
  reason: string;
};

/** A moment that will become a clip. */
export type ClipMoment = {
  rank: number;
  start: number;
  end: number;
  peak: number;
  score: number;
  title: string;
  category: ClipCategory;
  reason: string;
};

export const CLIP_LIMITS = {
  minCount: 1,
  maxCount: 12,
  defaultCount: 5,
  minLength: 10,
  maxLength: 90,
  /** Auto-picked clip length range when the user names none. */
  autoMin: 15,
  autoMax: 55,
  /** Longest range the user may cut by hand. */
  maxRange: 180,
  /** Audio is transcribed in chunks of this many seconds. */
  chunkSeconds: 600,
  /** Transcript windows scored by the model. */
  windowSeconds: 30,
  /** Windows per scoring request. */
  windowsPerRequest: 20,
  /** Candidates per rerank request. */
  candidatesPerRequest: 6
} as const;

/**
 * Reads a timestamp the way people write them: "1:23:45", "83:45", "5025",
 * "1h23m45s", "23m", "45s", "1:02.5". Returns seconds, or null if unreadable.
 */
export function parseTimestamp(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value !== "string") return null;
  const text = value.trim().toLowerCase();
  if (!text) return null;

  if (/^\d+(\.\d+)?$/.test(text)) return Number(text);

  const colon = text.match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/);
  if (colon) {
    const hours = colon[1] ? Number(colon[1]) : 0;
    const minutes = Number(colon[2]);
    const seconds = Number(colon[3]);
    if (seconds >= 60 || (colon[1] && minutes >= 60)) return null;
    return hours * 3600 + minutes * 60 + seconds;
  }

  const units = text.match(/^(?:(\d+)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m(?:in(?:utes?|s)?)?)?\s*(?:(\d+(?:\.\d+)?)\s*s(?:ec(?:onds?|s)?)?)?$/);
  if (units && (units[1] || units[2] || units[3])) {
    return Number(units[1] ?? 0) * 3600 + Number(units[2] ?? 0) * 60 + Number(units[3] ?? 0);
  }

  return null;
}

/** 83.4 → "1:23", 5025 → "1:23:45". */
export function formatTimestamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
