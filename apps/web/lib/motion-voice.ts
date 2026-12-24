import type { MotionPackage, TaskResult } from "@muse/shared";

/**
 * A reel's narration is a few hundred kilobytes of audio. The browser that made
 * the reel keeps it; requests, saved history and the tasks table only ever carry
 * the script. These helpers move the audio out of and back into a package.
 */

/** The package to send with an edit. Without its audio in hand, the narration is dropped so it gets re-recorded. */
export function withoutVoiceAudio(motion: MotionPackage): MotionPackage {
  const voice = motion.voice;
  if (!voice?.lines.length) return motion;
  if (voice.lines.some((line) => !line.audio)) {
    const { voice: _unusable, ...rest } = motion;
    return rest;
  }
  return { ...motion, voice: { ...voice, lines: voice.lines.map((line) => ({ ...line, audio: "" })) } };
}

/** Puts recorded clips back on the lines an edit left alone. */
export function withVoiceAudio(motion: MotionPackage, previous: MotionPackage | null): MotionPackage {
  const voice = motion.voice;
  if (!voice?.lines.some((line) => !line.audio)) return motion;
  const recorded = new Map((previous?.voice?.lines ?? []).map((line) => [line.text, line.audio]));
  return {
    ...motion,
    voice: { ...voice, lines: voice.lines.map((line) => (line.audio ? line : { ...line, audio: recorded.get(line.text) ?? "" })) }
  };
}

function motionIn(result: TaskResult | undefined): MotionPackage | null {
  const data = result?.data as { kind?: unknown; motion?: MotionPackage } | undefined;
  return data?.kind === "motion" && data.motion ? data.motion : null;
}

/** The same task result, minus narration audio. */
export function withoutResultAudio(result: TaskResult): TaskResult {
  const motion = motionIn(result);
  if (!motion?.voice?.lines.length) return result;
  return {
    ...result,
    data: {
      ...(result.data as Record<string, unknown>),
      motion: { ...motion, voice: { ...motion.voice, lines: motion.voice.lines.map((line) => ({ ...line, audio: "" })) } }
    }
  };
}

/** An edit's result with the clips it reused filled back in. */
export function restoreResultAudio(result: TaskResult, previous: MotionPackage | null): TaskResult {
  const motion = motionIn(result);
  if (!motion) return result;
  return { ...result, data: { ...(result.data as Record<string, unknown>), motion: withVoiceAudio(motion, previous) } };
}
