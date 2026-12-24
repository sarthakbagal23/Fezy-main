/**
 * The one way content skills talk to Groq: strict JSON out, one retry for the
 * failures a retry fixes, and errors a person can act on.
 */
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
export const COPY_MODEL = process.env.GROQ_CONTENT_MODEL ?? "openai/gpt-oss-120b";

/** How long a rate-limited request is worth waiting for before telling the user. */
const MAX_WAIT_MS = 20_000;

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };
export type JsonSchema = { name: string; strict: boolean; schema: unknown };

export type CompletionRequest = {
  messages: ChatMessage[];
  schema: JsonSchema;
  groqApiKey: string;
  temperature: number;
  /** Counts against the per-minute token limit as soon as it's asked for, so keep it close to what's needed. */
  maxTokens: number;
  /** Longest rate-limit wait worth sitting through, in ms. */
  maxWait?: number;
  /**
   * Take an answer that is whole but breaks the schema. Only for callers that
   * shape every field themselves.
   */
  lenient?: boolean;
  /** Finishes "I couldn't write …" when it fails: "that video". */
  what: string;
};

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Milliseconds until Groq will take another request, from its own header. */
function retryDelay(response: Response): number {
  const seconds = Number(response.headers.get("retry-after"));
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 2500;
}

/** The answer inside a "doesn't match the schema" error, when it's complete. */
function rejectedAnswer(detail: string): Record<string, unknown> | null {
  try {
    const { error } = JSON.parse(detail) as { error?: { failed_generation?: string } };
    const answer: unknown = JSON.parse(error?.failed_generation ?? "");
    return answer && typeof answer === "object" && !Array.isArray(answer) ? (answer as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function completeJson(request: CompletionRequest): Promise<Record<string, unknown>> {
  const failure = `I couldn't write ${request.what} just now. Try again in a moment.`;
  // Waiting for a turn and fixing a bad answer are different problems. Each gets one go.
  let waited = false;
  let retried = false;
  for (;;) {
    const response = await fetch(GROQ_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${request.groqApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: COPY_MODEL,
        response_format: { type: "json_schema", json_schema: request.schema },
        // Constrained copywriting, not open reasoning: low effort leaves the
        // completion budget for the JSON itself.
        reasoning_effort: "low",
        temperature: request.temperature,
        max_completion_tokens: request.maxTokens,
        messages: request.messages
      })
    });
    if (response.status === 429) {
      const delay = retryDelay(response);
      if (!waited && delay <= (request.maxWait ?? MAX_WAIT_MS)) {
        waited = true;
        await pause(delay);
        continue;
      }
      throw new Error("Fezy is experiencing a lot of traffic. Try again in a minute.");
    }
    if (response.status === 401) {
      throw new Error("Groq didn't accept the API key. Check it in Settings, under AI provider.");
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      // The model sometimes writes JSON its own schema check rejects. A second go fixes it.
      const rejected = request.lenient ? rejectedAnswer(detail) : null;
      if (rejected) return rejected;
      if (!retried && (response.status >= 500 || /json_validate_failed|failed_generation/i.test(detail))) {
        retried = true;
        continue;
      }
      console.error(`Groq request failed (${response.status}): ${detail.slice(0, 300)}`);
      throw new Error(failure);
    }
    const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    try {
      const parsed: unknown = JSON.parse(payload.choices?.[0]?.message?.content ?? "");
      if (parsed && typeof parsed === "object") return parsed as Record<string, unknown>;
    } catch {
      // Cut off mid-answer: same treatment as a rejected one.
    }
    if (retried) throw new Error(failure);
    retried = true;
  }
}
