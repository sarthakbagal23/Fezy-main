/**
 * Structural subset of the chat message union used for intent routing. Kept
 * minimal so this module stays pure and easy to test without React.
 */
export type RouterMessage = {
  role: "user" | "assistant";
  kind: "text" | "acknowledgement" | "thinking" | "intent" | "stats";
  text?: string;
  intent?: { skill: string; action: string; parameters: Record<string, unknown> };
  status?: "pending" | "approved" | "running" | "done" | "failed" | "cancelled";
  result?: { message?: string; data?: unknown };
};

const MAX_CONTEXT_ENTRIES = 4;
const MAX_ENTRY_CHARS = 500;
/** What the router can use to resolve a follow-up. Everything else attached to an action is for the skill. */
const ROUTED_PARAMETERS = ["url", "request", "instructions", "instruction", "idea", "table", "repo"] as const;

function capEntry(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, MAX_ENTRY_CHARS);
}

function routedParameters(parameters: Record<string, unknown>): string {
  const kept = ROUTED_PARAMETERS.filter((key) => typeof parameters[key] === "string").map((key) => [
    key,
    (parameters[key] as string).slice(0, 160)
  ]);
  return JSON.stringify(Object.fromEntries(kept)).slice(0, 380);
}

function describe(message: RouterMessage): string | null {
  if (message.kind === "acknowledgement" || message.kind === "thinking") return null;
  if (message.role === "user") return `User: ${message.text || "(sent a video)"}`;
  if (message.kind === "text" || message.kind === "stats") return message.text ? `Fez: ${message.text}` : null;
  // An approved question is followed by the work itself, which says more.
  if (!message.intent || message.status === "approved") return null;

  const { skill, action, parameters } = message.intent;
  const verb =
    message.status === "done" ? "finished" : message.status === "failed" ? "tried and failed" : message.status === "cancelled" ? "was told not to do" : message.status === "pending" ? "asked for a yes to do" : "is doing";
  return `Fez ${verb} ${skill}/${action} with ${routedParameters(parameters ?? {})}.`;
}

/**
 * A deliberately tiny trace for intent routing: enough to know that "make it
 * pink" is about the reel Fez just made, without sending the transcript. The
 * latest action is always in it, however much small talk came after.
 *
 * Contract: at most 4 entries, each at most 500 chars (the API keeps 4).
 */
export function recentRouterContext(messages: readonly RouterMessage[]): string[] {
  const entries = messages
    .map((message) => ({ message, text: describe(message) }))
    .filter((entry): entry is { message: RouterMessage; text: string } => Boolean(entry.text));
  const recent = entries.slice(-MAX_CONTEXT_ENTRIES);
  if (!recent.some((entry) => entry.message.kind === "intent")) {
    const lastAction = entries.filter((entry) => entry.message.kind === "intent").pop();
    if (lastAction) recent.splice(0, recent.length === MAX_CONTEXT_ENTRIES ? 1 : 0, lastAction);
  }
  return recent.map((entry) => capEntry(entry.text));
}
