import { CLIP_LIMITS, type ClipWindow } from "@muse/shared";
import { NextResponse } from "next/server";
import { requireAuth } from "../../../../lib/auth";
import { assertClipJob, ClipApiError, groqKeyFor, scoreWindows } from "../../../../lib/clips/server";
import { parseJsonBody } from "../../../../lib/request-body";
import { clipErrorResponse } from "../_shared";

export const maxDuration = 60;

type Body = { jobId?: unknown; focus?: unknown; windows?: unknown };

function readWindows(value: unknown): ClipWindow[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > CLIP_LIMITS.windowsPerRequest) {
    throw new ClipApiError("Send 1-20 windows.");
  }
  return value.map((raw) => {
    const w = (raw ?? {}) as Record<string, unknown>;
    const index = Number(w.index);
    const start = Number(w.start);
    const end = Number(w.end);
    if (![index, start, end].every(Number.isFinite) || typeof w.text !== "string") {
      throw new ClipApiError("Bad window.");
    }
    return { index, start, end, text: w.text.slice(0, 1200) };
  });
}

/** POST /api/clips/score — scores up to 20 transcript windows. */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = await parseJsonBody<Body>(request, 64_000);
    await assertClipJob(user.id, body.jobId);
    const windows = readWindows(body.windows);
    const focus = typeof body.focus === "string" ? body.focus.slice(0, 200) : "";
    const scores = await scoreWindows(windows, focus, await groqKeyFor(user.id));
    return NextResponse.json({ scores });
  } catch (error) {
    return clipErrorResponse(error, "Couldn't score the moments.");
  }
}
