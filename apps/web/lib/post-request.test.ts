import { describe, expect, it } from "vitest";
import { buildLinkedInPostBody, escapeLinkedInText, isLinkedInTokenExpired, parseLinkedInOAuthState } from "./linkedin";
import { parsePostRequest, PostRequestError } from "./post-request";

const NOW = new Date("2026-12-25T12:00:00Z");

describe("parsePostRequest (approval gate)", () => {
  it("refuses anything without approved: true", () => {
    for (const approved of [undefined, false, "true", 1, null]) {
      expect(() => parsePostRequest({ text: "hi", approved }, NOW)).toThrow(PostRequestError);
    }
    try {
      parsePostRequest({ text: "hi" }, NOW);
    } catch (e) {
      expect((e as PostRequestError).status).toBe(403);
    }
  });

  it("accepts an approved text post and trims it", () => {
    expect(parsePostRequest({ text: "  hello ", approved: true }, NOW)).toEqual({
      text: "hello",
      carousel: null,
      scheduledFor: null
    });
  });

  it("rejects empty, oversize and invalid carousels", () => {
    expect(() => parsePostRequest({ text: " ", approved: true }, NOW)).toThrow();
    expect(() => parsePostRequest({ text: "x".repeat(3001), approved: true }, NOW)).toThrow();
    expect(() => parsePostRequest({ text: "ok", approved: true, carousel: { nope: 1 } }, NOW)).toThrow();
  });

  it("validates the schedule window", () => {
    const at = (ms: number) => new Date(NOW.getTime() + ms).toISOString();
    expect(() => parsePostRequest({ text: "a", approved: true, scheduledFor: at(-1000) }, NOW)).toThrow();
    expect(() => parsePostRequest({ text: "a", approved: true, scheduledFor: at(90 * 86_400_000) }, NOW)).toThrow();
    expect(() => parsePostRequest({ text: "a", approved: true, scheduledFor: "soon" }, NOW)).toThrow();
    const ok = parsePostRequest({ text: "a", approved: true, scheduledFor: at(2 * 3600_000) }, NOW);
    expect(ok.scheduledFor?.toISOString()).toBe(at(2 * 3600_000));
  });
});

describe("linkedin helpers", () => {
  it("escapes markup characters but keeps hashtags", () => {
    expect(escapeLinkedInText("#launch (beta) @me")).toBe("#launch \\(beta\\) \\@me");
  });

  it("builds text, single-image and multi-image bodies", () => {
    const base = { authorUrn: "urn:li:person:1", text: "hi", altText: "alt" };
    expect(buildLinkedInPostBody({ ...base, imageUrns: [] }).content).toBeUndefined();
    expect(buildLinkedInPostBody({ ...base, imageUrns: ["urn:li:image:a"] }).content).toEqual({
      media: { id: "urn:li:image:a", altText: "alt" }
    });
    const multi = buildLinkedInPostBody({ ...base, imageUrns: ["a", "b"] }) as { content: { multiImage: { images: unknown[] } } };
    expect(multi.content.multiImage.images).toHaveLength(2);
    expect(buildLinkedInPostBody({ ...base, imageUrns: [] })).toMatchObject({ visibility: "PUBLIC", lifecycleState: "PUBLISHED" });
  });

  it("parses state and detects expiry", () => {
    const raw = Buffer.from(JSON.stringify({ nonce: "n", workspaceId: "w", userId: "u" })).toString("base64url");
    expect(parseLinkedInOAuthState(raw).workspaceId).toBe("w");
    expect(() => parseLinkedInOAuthState(Buffer.from("{}").toString("base64url"))).toThrow();
    expect(isLinkedInTokenExpired({ expiresAt: "2026-01-01T00:00:00Z" }, NOW.getTime())).toBe(true);
    expect(isLinkedInTokenExpired({ expiresAt: "2027-01-01T00:00:00Z" }, NOW.getTime())).toBe(false);
  });
});
