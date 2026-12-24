/**
 * Backgrounds for the agent chat. Each id maps to a `[data-chat-bg="…"]` rule
 * in globals.css that sets `--chat-bg`, so the chat and the picker's swatches
 * paint from the same source.
 */
export const CHAT_BACKGROUNDS = {
  plain: "Plain",
  paper: "Paper",
  doodles: "Doodles",
  golden: "Golden hour",
  aurora: "Aurora",
  snow: "Snow"
} as const;

export type ChatBackground = keyof typeof CHAT_BACKGROUNDS;

/** Backgrounds that were replaced, so a saved choice still lands somewhere sensible. */
const REPLACED: Record<string, ChatBackground> = { confetti: "snow" };

/** Reads a saved background, or null if it was never a real one. */
export function readChatBackground(value: unknown): ChatBackground | null {
  if (typeof value !== "string") return null;
  if (Object.hasOwn(CHAT_BACKGROUNDS, value)) return value as ChatBackground;
  return REPLACED[value] ?? null;
}
