import { CLIP_LIMITS, type ClipCandidate } from "@muse/shared";
import { NextResponse } from "next/server";
import { requireAuth } from "../../../../lib/auth";
import { assertClipJob, ClipApiError, groqKeyFor, rerankCandidates } from "../../../../lib/clips/server";
import { parseJsonBody } from "../../../../lib/request-body";
import { clipErrorResponse } from "../_shared";

export const maxDuration = 60;

type Body = { jobId?: unknown; focus?: unknown; length?: unknown; candidates?: unknown };

function readCandidates(value: unknown): ClipCandidate[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > CLIP_LIMITS.candidatesPerRequest) {
    throw new ClipApiError("Send 1-6 candidates.");
  }
  return value.map((raw) => {
    const c = (raw ?? {}) as Record<string, unknown>;
    const nums = [c.id, c.start, c.end, c.peak, c.signalScore].map(Number);
    if (!nums.every(Number.isFinite) || typeof c.context !== "string") throw new ClipApiError("Bad candidate.");
    const [id, start, end, peak, signalScore] = nums;
    return { id, start, end, peak, signalScore, context: c.context.slice(0, 4000) };
  });
}

/** POST /api/clips/rerank — final pass over up to 6 candidates: keep, edges, title. */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = await parseJsonBody<Body>(request, 64_000);
    await assertClipJob(user.id, body.jobId);
    const candidates = readCandidates(body.candidates);
    const focus = typeof body.focus === "string" ? body.focus.slice(0, 200) : "";
    const length = Number(body.length);
    const reranks = await rerankCandidates(
      candidates,
      { focus, length: Number.isFinite(length) && length > 0 ? length : null },
      await groqKeyFor(user.id)
    );
    return NextResponse.json({ reranks });
  } catch (error) {
    return clipErrorResponse(error, "Couldn't pick the best clips.");
  }
}
