import { describe, expect, it } from "vitest";
import { formatTimestamp, parseTimestamp } from "@muse/shared";
import { buildClipJob } from "./stream-clipper.js";

describe("parseTimestamp", () => {
  it("reads the ways people write times", () => {
    expect(parseTimestamp("1:23:45")).toBe(5025);
    expect(parseTimestamp("83:45")).toBe(5025);
    expect(parseTimestamp("5025")).toBe(5025);
    expect(parseTimestamp("1h23m45s")).toBe(5025);
    expect(parseTimestamp("23m")).toBe(1380);
    expect(parseTimestamp("45s")).toBe(45);
    expect(parseTimestamp("1:02.5")).toBe(62.5);
    expect(parseTimestamp(90)).toBe(90);
  });

  it("rejects nonsense", () => {
    expect(parseTimestamp("")).toBeNull();
    expect(parseTimestamp("soon")).toBeNull();
    expect(parseTimestamp("1:75")).toBeNull();
    expect(parseTimestamp(-4)).toBeNull();
  });

  it("formats back", () => {
    expect(formatTimestamp(83.4)).toBe("1:23");
    expect(formatTimestamp(5025)).toBe("1:23:45");
  });
});

describe("buildClipJob", () => {
  it("defaults an auto job", () => {
    expect(buildClipJob("clip_video", {})).toEqual({
      kind: "clip-job",
      mode: "auto",
      count: 5,
      length: null,
      focus: ""
    });
  });

  it("clamps count and length and keeps the focus", () => {
    const job = buildClipJob("clip_video", { count: "40 clips", length: 5, focus: "funny moments" });
    expect(job.count).toBe(12);
    expect(job.length).toBe(10);
    expect(job.focus).toBe("funny moments");
  });

  it("keeps a pasted link so the card can mention it", () => {
    const job = buildClipJob("clip_video", { focus: "clip https://twitch.tv/videos/123." });
    expect(job.link).toBe("https://twitch.tv/videos/123");
  });

  it("builds a range job", () => {
    const job = buildClipJob("clip_range", { start: "1:23:45", end: "1:24:20", title: "He did it" });
    expect(job).toMatchObject({ mode: "range", start: 5025, end: 5060, title: "He did it" });
  });

  it("rejects bad ranges", () => {
    expect(() => buildClipJob("clip_range", { start: "2:00", end: "1:00" })).toThrow(/after the start/);
    expect(() => buildClipJob("clip_range", { start: "0:00", end: "10:00" })).toThrow(/under/);
    expect(() => buildClipJob("clip_range", { start: "later" })).toThrow(/start and an end/);
  });

  it("reads the layout the user asked for", () => {
    expect(buildClipJob("clip_video", { style: "facecam on top" }).style).toBe("facecam");
    expect(buildClipJob("clip_video", { style: "subway surfers underneath" }).style).toBe("gameplay");
    expect(buildClipJob("clip_video", { style: "full screen" }).style).toBe("crop");
    expect(buildClipJob("clip_video", {}).style).toBeUndefined();
  });
});
