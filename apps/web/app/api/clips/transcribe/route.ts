import { NextResponse } from "next/server";
import { requireAuth } from "../../../../lib/auth";
import { assertClipJob, ClipApiError, groqKeyFor, transcribeChunk } from "../../../../lib/clips/server";
import { clipErrorResponse } from "../_shared";

export const maxDuration = 60;

/** Vercel caps request bodies at 4.5 MB; the browser sends ~2 MB chunks. */
const MAX_CHUNK_BYTES = 4_200_000;

/**
 * POST /api/clips/transcribe — multipart: `audio` (an mp3 chunk the browser
 * cut from the user's video), `offset` (seconds into the video), `jobId`.
 * Returns the chunk's words with timestamps in video time.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const length = Number(request.headers.get("content-length") ?? 0);
    if (length > MAX_CHUNK_BYTES) throw new ClipApiError("Audio chunk too large.", 413);

    const form = await request.formData();
    await assertClipJob(user.id, form.get("jobId"));

    const audio = form.get("audio");
    if (!(audio instanceof Blob) || audio.size === 0) throw new ClipApiError("Missing audio.");
    if (audio.size > MAX_CHUNK_BYTES) throw new ClipApiError("Audio chunk too large.", 413);

    const offset = Number(form.get("offset"));
    if (!Number.isFinite(offset) || offset < 0 || offset > 24 * 3600) throw new ClipApiError("Bad offset.");

    const words = await transcribeChunk(audio, offset, await groqKeyFor(user.id));
    return NextResponse.json({ words });
  } catch (error) {
    return clipErrorResponse(error, "Couldn't transcribe that part of the video.");
  }
}
