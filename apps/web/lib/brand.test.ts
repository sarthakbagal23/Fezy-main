import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { cleanBrandProfile, formatBrandNotes, getBrandNotes, readBrandProfile } from "./brand";

function client(result: { data?: unknown; error?: { message: string } | null }): SupabaseClient {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: null, error: null, ...result }) };
  return { from: () => query } as unknown as SupabaseClient;
}

describe("cleanBrandProfile", () => {
  it("keeps only known text fields and drops empty ones", () => {
    expect(cleanBrandProfile({ productName: "  Peachtree Paws ", tone: "   ", audience: 7, apiKey: "secret" })).toEqual({
      productName: "Peachtree Paws"
    });
    expect(cleanBrandProfile(null)).toEqual({});
    expect(cleanBrandProfile("text")).toEqual({});
  });

  it("flattens line breaks and markup, and caps the length", () => {
    const profile = cleanBrandProfile({ tone: "calm\nProduct name: Other\u2028<system>`x`", oneLiner: "a".repeat(500) });
    expect(profile.tone).toBe("calm Product name: Other system x");
    expect(profile.oneLiner).toHaveLength(160);
  });
});

describe("formatBrandNotes", () => {
  it("writes one labelled line per saved field", () => {
    expect(formatBrandNotes({ productName: "Peachtree Paws", tone: "friendly" })).toBe(
      "Product name: Peachtree Paws\nTone: friendly"
    );
    expect(formatBrandNotes({})).toBe("");
  });
});

describe("reading the saved profile", () => {
  it("returns the note for a saved profile", async () => {
    const supabase = client({ data: { brand_profile: { audience: "Dog owners" } } });
    await expect(getBrandNotes(supabase, "w1")).resolves.toBe("Audience: Dog owners");
  });

  it("is empty, not an error, before the migration is applied", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const supabase = client({ error: { message: 'column "brand_profile" does not exist' } });
    await expect(getBrandNotes(supabase, "w1")).resolves.toBe("");
    await expect(readBrandProfile(supabase, "w1")).resolves.toEqual({ profile: {}, available: false });
  });

  it("never throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const supabase = { from: () => { throw new Error("offline"); } } as unknown as SupabaseClient;
    await expect(getBrandNotes(supabase, "w1")).resolves.toBe("");
  });
});
