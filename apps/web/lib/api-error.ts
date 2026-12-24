export function getErrorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

export async function readApiError(response: Response, fallback?: string): Promise<string> {
  try {
    const payload = (await response.json()) as { error?: unknown; message?: unknown };

    if (typeof payload.error === "string" && payload.error.trim()) {
      return payload.error;
    }

    if (typeof payload.message === "string" && payload.message.trim()) {
      return payload.message;
    }
  } catch {
    // Ignore JSON parse failures and fall back to status text.
  }

  if (response.statusText) {
    return response.statusText;
  }

  return fallback ?? "Something went wrong. Please try again.";
}
