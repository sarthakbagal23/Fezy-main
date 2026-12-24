import { describe, expect, it } from "vitest";
import type { ClipWord } from "@muse/shared";
import {
  buildWindows,
  captionGroups,
  clipBounds,
  emojiPops,
  energySpikes,
  finalizeMoments,
  pickCandidates,
  snapToPauses
} from "./detect";

/** A word every 0.5 s from `from` to `to`, with a pause every 10 words. */
function speech(from: number, to: number, text = "word"): ClipWord[] {
  const out: ClipWord[] = [];
  let t = from;
  let n = 0;
  while (t < to) {
    out.push({ word: text, start: t, end: t + 0.35 });
    n += 1;
    t += n % 10 === 0 ? 1.2 : 0.5;
  }
  return out;
}

describe("buildWindows", () => {
  it("skips quiet windows and keeps their index", () => {
    const words = [...speech(0, 20), ...speech(65, 85)];
    const windows = buildWindows(words, 90, 30);
    expect(windows.map((w) => w.index)).toEqual([0, 2]);
    expect(windows[0].text.startsWith("word word")).toBe(true);
  });
});

describe("energySpikes", () => {
  it("flags a sudden jump, not a steady loud level", () => {
    const levels = new Array(120).fill(-30);
    levels[90] = -12;
    const spikes = energySpikes(levels);
    expect(spikes[90]).toBeGreaterThan(0.5);
    expect(spikes[50]).toBe(0);
  });
});

describe("clipBounds", () => {
  it("keeps the clip inside the video", () => {
    expect(clipBounds(5, { count: 1, length: null, duration: 100 })).toEqual({ start: 0, end: 35 });
    expect(clipBounds(98, { count: 1, length: null, duration: 100 })).toEqual({ start: 65, end: 100 });
    expect(clipBounds(50, { count: 1, length: 30, duration: 100 })).toEqual({ start: 29, end: 59 });
  });
});

describe("pickCandidates", () => {
  it("ranks the model's best windows first and never overlaps", () => {
    const words = speech(0, 600);
    const spikes = new Array(600).fill(0);
    const scores = [
      { index: 2, score: 4, peak: 75, category: "funny" as const, reason: "" },
      { index: 10, score: 9, peak: 310, category: "hype" as const, reason: "" },
      { index: 11, score: 8, peak: 320, category: "hype" as const, reason: "" }
    ];
    const candidates = pickCandidates(scores, spikes, words, { count: 2, length: null, duration: 600 });
    expect(candidates[0].peak).toBe(310);
    expect(candidates.map((c) => c.peak)).not.toContain(320);
    expect(candidates[0].context).toContain("[");
  });
});

describe("snapToPauses", () => {
  it("moves edges to a nearby pause", () => {
    const words = speech(0, 120);
    const snapped = snapToPauses(10.1, 40.1, words);
    const startsOnWord = words.some((w) => Math.abs(w.start - snapped.start) < 0.2);
    expect(startsOnWord).toBe(true);
    expect(snapped.end - snapped.start).toBeGreaterThan(25);
  });
});

describe("finalizeMoments", () => {
  it("keeps the reranker's picks, best first, with its titles", () => {
    const words = speech(0, 600);
    const options = { count: 2, length: null, duration: 600 };
    const candidates = [
      { id: 0, start: 100, end: 135, peak: 125, signalScore: 6, context: "" },
      { id: 1, start: 300, end: 335, peak: 325, signalScore: 5, context: "" },
      { id: 2, start: 400, end: 435, peak: 425, signalScore: 9, context: "" }
    ];
    const moments = finalizeMoments(
      candidates,
      [
        { id: 0, keep: true, score: 6, start: 105, end: 132, title: "First", category: "funny", reason: "" },
        { id: 1, keep: true, score: 9, start: 300, end: 330, title: "Best", category: "hype", reason: "" },
        { id: 2, keep: false, score: 2, start: 400, end: 430, title: "Nope", category: "other", reason: "" }
      ],
      words,
      options
    );
    expect(moments.map((m) => m.title)).toEqual(["Best", "First"]);
    expect(moments[0].rank).toBe(1);
  });
});

describe("captionGroups", () => {
  it("groups up to 3 words and breaks at punctuation", () => {
    const words: ClipWord[] = [
      { word: "he", start: 10, end: 10.2 },
      { word: "did", start: 10.3, end: 10.5 },
      { word: "it!", start: 10.6, end: 10.9 },
      { word: "no", start: 11, end: 11.2 },
      { word: "way", start: 11.3, end: 11.5 }
    ];
    const groups = captionGroups(words, 10);
    expect(groups.map((g) => g.words.map((w) => w.word).join(" "))).toEqual(["he did it!", "no way"]);
    expect(groups[0].start).toBeCloseTo(0);
  });
});

describe("emojiPops", () => {
  it("pops on trigger words, spaced out", () => {
    const words: ClipWord[] = [
      { word: "that's", start: 1, end: 1.2 },
      { word: "insane", start: 1.3, end: 1.6 },
      { word: "lol", start: 2, end: 2.2 },
      { word: "oh", start: 6, end: 6.1 },
      { word: "my", start: 6.2, end: 6.3 },
      { word: "god", start: 6.4, end: 6.6 }
    ];
    expect(emojiPops(words, 0)).toEqual([
      { emoji: "🔥", at: 1.3 },
      { emoji: "😱", at: 6 }
    ]);
  });
});
