import { describe, expect, it } from "vitest";
import { isStatsQuestion } from "./stats-question";
import { parseCollected, trackingEndpoint } from "./site-stats";

describe("isStatsQuestion", () => {
  it("answers number questions for free", () => {
    for (const text of ["how many signups?", "How many sign-ups so far?", "how many people joined my waitlist", "how's my site doing?", "any new signups today", "show me my stats", "hey fez how many page views this week"]) {
      expect(isStatsQuestion(text), text).toBe(true);
    }
  });

  it("leaves other requests to the router", () => {
    for (const text of ["how many users are in my table", "add a signup form", "make a carousel about our signups", "how many rows in orders", "build me a page about views", "delete my waitlist"]) {
      expect(isStatsQuestion(text), text).toBe(false);
    }
  });
});

describe("the public collector", () => {
  const key = "a".repeat(24);

  it("strips query strings from click targets", () => {
    const event = parseCollected(JSON.stringify({ key, kind: "click", source: "reel", target: "https://x.com/a?email=me@x.com#h" }));
    expect(event?.target).toBe("https://x.com/a");
    expect(event?.source).toBe("reel");
  });

  it("rejects junk", () => {
    expect(parseCollected("nope")).toBeNull();
    expect(parseCollected(JSON.stringify({ key: "short", kind: "view" }))).toBeNull();
    expect(parseCollected(JSON.stringify({ key, kind: "purchase" }))).toBeNull();
    expect(parseCollected("x".repeat(5000))).toBeNull();
  });

  it("only reports to a public https address", () => {
    expect(trackingEndpoint("http://localhost:3000")).toBeNull();
    expect(trackingEndpoint("https://usemuse.dev/")).toBe("https://usemuse.dev/api/collect");
  });
});
