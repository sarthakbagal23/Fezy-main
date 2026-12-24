/**
 * The line under a finished piece saying what was invented, so nothing made up
 * goes out unnoticed. Every content skill words it the same way.
 */

const GENERIC = new Set(["name", "names", "brand", "business", "company", "product", "service", "area", "button", "label", "title", "website", "site"]);

/** "The name Peachtree Paws" isn't made up when the user's own message has Peachtree Paws in it. */
function alreadySaid(item: string, source: string): boolean {
  const said = source.toLowerCase();
  const telling = (item.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).filter((word) => !GENERIC.has(word));
  return telling.length > 0 && telling.every((word) => said.includes(word));
}

/**
 * @param items what the model says it invented
 * @param source the user's own words
 * @param brand the name in the finished piece, to catch "the brand name" when the user gave it
 */
export function madeUpNote(items: unknown, source: string, brand = ""): string {
  const gaveBrand = brand.length > 1 && source.toLowerCase().includes(brand.toLowerCase());
  const made = (Array.isArray(items) ? items : [])
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.replace(/\s+/g, " ").replace(/[.;\s]+$/, "").trim())
    .filter((item) => item && item.length <= 60 && !alreadySaid(item, source))
    .filter((item) => !(gaveBrand && /^(?:the |a )?(?:brand|business|company|product|app)?\s*name$/i.test(item)))
    .slice(0, 5);
  if (made.length === 0) return "";
  const list = made.length === 1 ? made[0] : `${made.slice(0, -1).join(", ")} and ${made[made.length - 1]}`;
  return `I made up ${list}. Tell me the real details and I'll swap them in.`;
}
