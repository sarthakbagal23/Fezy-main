import type { MotionPackage } from "@muse/shared";
import { describe, expect, it } from "vitest";
import { restoreResultAudio, withoutResultAudio, withoutVoiceAudio } from "./motion-voice";

const clip = "data:audio/mpeg;base64,AAAA";
const reel = (lines: Array<{ at: number; text: string; audio: string }>): MotionPackage => ({
  videos: [],
  assets_to_fetch: [],
  caption: "",
  sources: [],
  notes: [],
  voice: { provider: "fish", voiceId: "v", model: "m", lines }
});

describe("reel narration audio", () => {
  it("sends only the script with an edit", () => {
    const sent = withoutVoiceAudio(reel([{ at: 0, text: "In this town.", audio: clip }]));
    expect(sent.voice?.lines).toEqual([{ at: 0, text: "In this town.", audio: "" }]);
  });

  it("drops a narration whose audio is gone, so the edit records it again", () => {
    expect(withoutVoiceAudio(reel([{ at: 0, text: "Hi.", audio: "" }])).voice).toBeUndefined();
  });

  it("puts clips back on unchanged lines and keeps freshly recorded ones", () => {
    const previous = reel([{ at: 0, text: "Same.", audio: clip }, { at: 2, text: "Old.", audio: "data:audio/mpeg;base64,OLD" }]);
    const fresh = "data:audio/mpeg;base64,NEW";
    const result = restoreResultAudio(
      { success: true, data: { kind: "motion", motion: reel([{ at: 0, text: "Same.", audio: "" }, { at: 2, text: "New.", audio: fresh }]) } },
      previous
    );
    const motion = (result.data as { motion: MotionPackage }).motion;
    expect(motion.voice?.lines.map((line) => line.audio)).toEqual([clip, fresh]);
  });

  it("keeps audio out of stored history without touching other results", () => {
    const stored = withoutResultAudio({ success: true, data: { kind: "motion", motion: reel([{ at: 0, text: "Hi.", audio: clip }]) } });
    expect(JSON.stringify(stored)).not.toContain("base64");
    const other = { success: true, data: { kind: "count", count: 3 } };
    expect(withoutResultAudio(other)).toBe(other);
  });
});
