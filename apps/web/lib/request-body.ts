/**
 * JSON request parsing with a hard byte limit. Route handlers should never
 * call request.json() directly for public or billable endpoints: a missing
 * Content-Length header must not permit an unbounded body to be buffered.
 */
export class RequestBodyError extends Error {
  constructor(message: string, public readonly status: 400 | 413 = 400) {
    super(message);
    this.name = "RequestBodyError";
  }
}

export async function parseJsonBody<T>(request: Request, maxBytes: number): Promise<T> {
  const contentLength = request.headers.get("content-length");
  if (contentLength) {
    const declaredLength = Number(contentLength);
    if (!Number.isSafeInteger(declaredLength) || declaredLength < 0) {
      throw new RequestBodyError("Invalid Content-Length header.");
    }
    if (declaredLength > maxBytes) {
      throw new RequestBodyError("Request body is too large.", 413);
    }
  }

  if (!request.body) {
    throw new RequestBodyError("Request body is required.");
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw new RequestBodyError("Request body is too large.", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch {
    throw new RequestBodyError("Request body must be valid JSON.");
  }
}

function isSafeJsonValue(value: unknown, depth = 0): boolean {
  if (value === null || typeof value === "boolean" || typeof value === "number") {
    return true;
  }
  if (typeof value === "string") return value.length <= 32_000;
  if (depth >= 6) return false;

  if (Array.isArray(value)) {
    return value.length <= 100 && value.every((entry) => isSafeJsonValue(entry, depth + 1));
  }

  if (typeof value === "object") {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return false;
    const entries = Object.entries(value);
    return (
      entries.length <= 64 &&
      entries.every(
        ([key, entry]) => key.length <= 100 && isSafeJsonValue(entry, depth + 1)
      )
    );
  }

  return false;
}

/** Validates the bounded, JSON-only parameter shape passed into skill code. */
export function isSafeJsonObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    isSafeJsonValue(value)
  );
}
