import {
  CLIP_LIMITS,
  parseClipStyle,
  parseTimestamp,
  type ClipJobRequest,
  type TaskResult
} from "@muse/shared";
import type { Skill } from "./types.js";

/**
 * Clipping — finds the best moments in a recorded stream or long video and
 * cuts them into captioned 9:16 clips.
 *
 * This skill only turns what the user asked for into a clip job. The video
 * never reaches the server: the user's browser reads it, sends audio chunks to
 * /api/clips/transcribe, asks /api/clips/score + /api/clips/rerank which
 * moments to keep, and renders the clips itself. Live streams need a machine
 * that stays up for hours, so they come later.
 */

const LINK_RE = /\bhttps?:\/\/[^\s<>"']+/i;

function toInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
  if (typeof value === "string") {
    const match = value.match(/\d+/);
    if (match) return Number(match[0]);
  }
  return null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function text(value: unknown, max = 200): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Pulls a link out of any string param, so a pasted URL survives routing. */
function findLink(params: Record<string, unknown>): string | undefined {
  for (const value of Object.values(params)) {
    if (typeof value === "string") {
      const match = value.match(LINK_RE);
      if (match) return match[0].replace(/[.,!?;:)\]]+$/, "");
    }
  }
  return undefined;
}

export function buildClipJob(action: string, params: Record<string, unknown>): ClipJobRequest {
  const link = findLink(params);
  const count = clamp(toInt(params.count) ?? CLIP_LIMITS.defaultCount, CLIP_LIMITS.minCount, CLIP_LIMITS.maxCount);
  const lengthRaw = toInt(params.length);
  const length =
    lengthRaw === null ? null : clamp(lengthRaw, CLIP_LIMITS.minLength, CLIP_LIMITS.maxLength);
  const focus = text(params.focus);
  const style = parseClipStyle(params.style);

  if (action === "clip_range") {
    const start = parseTimestamp(params.start);
    const end = parseTimestamp(params.end);
    if (start === null || end === null) {
      throw new Error("I need a start and an end, like 1:23:45 to 1:24:20.");
    }
    if (end <= start) {
      throw new Error("The end has to come after the start.");
    }
    if (end - start > CLIP_LIMITS.maxRange) {
      throw new Error(`That's ${Math.round(end - start)} seconds. Keep a hand-picked clip under ${CLIP_LIMITS.maxRange / 60} minutes.`);
    }
    return {
      kind: "clip-job",
      mode: "range",
      count: 1,
      length: null,
      focus: "",
      start,
      end,
      ...(text(params.title, 80) ? { title: text(params.title, 80) } : {}),
      ...(link ? { link } : {}),
      ...(style ? { style } : {})
    };
  }

  return {
    kind: "clip-job",
    mode: "auto",
    count,
    length,
    focus,
    ...(link ? { link } : {}),
    ...(style ? { style } : {})
  };
}

export const streamClipper: Skill = {
  name: "stream-clipper",
  actions: ["clip_video", "clip_range"],
  async execute(action, params): Promise<TaskResult> {
    try {
      const job = buildClipJob(action, params ?? {});
      return {
        success: true,
        data: job,
        message:
          job.mode === "range"
            ? "Drop the video and I'll cut that part."
            : "Drop the video and I'll find the best moments."
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Couldn't set up the clips."
      };
    }
  }
};
