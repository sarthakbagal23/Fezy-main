/** What Fezy remembers about a workspace's product and brand. */
import type { SupabaseClient } from "@supabase/supabase-js";

export type BrandProfile = {
  productName?: string;
  oneLiner?: string;
  audience?: string;
  tone?: string;
};

/** Each saved field, its length cap, and the label content prompts see. */
export const BRAND_FIELDS = [
  { key: "productName", max: 60, note: "Product name" },
  { key: "oneLiner", max: 160, note: "What it is" },
  { key: "audience", max: 120, note: "Audience" },
  { key: "tone", max: 80, note: "Tone" }
] as const;

/** One plain line: no control characters or markup brackets, within the cap. */
function oneLine(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const flat = value
    .replace(/[\p{Cc}\p{Cf}\u2028\u2029<>`]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return [...flat].slice(0, max).join("").trim();
}

/** Keeps only the four known fields, cleaned. Safe to call on anything. */
export function cleanBrandProfile(value: unknown): BrandProfile {
  const raw = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const profile: BrandProfile = {};
  for (const { key, max } of BRAND_FIELDS) {
    const text = oneLine(raw[key], max);
    if (text) profile[key] = text;
  }
  return profile;
}

/** "Label: value" lines. packages/skills/src/skills/brand-note.ts frames them. */
export function formatBrandNotes(profile: BrandProfile): string {
  const clean = cleanBrandProfile(profile);
  return BRAND_FIELDS.flatMap(({ key, note }) => (clean[key] ? [`${note}: ${clean[key]}`] : [])).join("\n");
}

/** `available` is false when the column can't be read, e.g. the migration isn't applied. */
export async function readBrandProfile(
  supabase: SupabaseClient,
  workspaceId: string
): Promise<{ profile: BrandProfile; available: boolean }> {
  try {
    const { data, error } = await supabase
      .from("workspaces")
      .select("brand_profile")
      .eq("id", workspaceId)
      .maybeSingle<{ brand_profile: unknown }>();

    if (error) {
      console.error("Failed to read brand profile:", error.message);
      return { profile: {}, available: false };
    }
    return { profile: cleanBrandProfile(data?.brand_profile), available: true };
  } catch (error) {
    console.error("Failed to read brand profile:", error);
    return { profile: {}, available: false };
  }
}

/** A short note for content prompts. Empty when nothing is saved. Never throws. */
export async function getBrandNotes(supabase: SupabaseClient, workspaceId: string): Promise<string> {
  const { profile } = await readBrandProfile(supabase, workspaceId);
  return formatBrandNotes(profile);
}
