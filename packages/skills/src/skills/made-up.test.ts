import { describe, expect, it } from "vitest";
import { madeUpNote } from "./made-up.js";

describe("madeUpNote", () => {
  it("lists what was invented", () => {
    expect(madeUpNote(["the brand name", "the tagline."], "a video for my cafe", "Bluebird")).toBe(
      "I made up the brand name and the tagline. Tell me the real details and I'll swap them in."
    );
  });
  it("leaves out what the user said themselves", () => {
    expect(madeUpNote(["the brand name", "the name Crumb & Co"], "a reel for Crumb & Co", "Crumb & Co")).toBe("");
    expect(madeUpNote(undefined, "")).toBe("");
  });
});
