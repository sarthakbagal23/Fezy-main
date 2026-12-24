import { NextResponse } from "next/server";
import { RequestBodyError } from "../../../lib/request-body";
import { ClipApiError } from "../../../lib/clips/server";

/** Maps a thrown error from a clip route to a JSON response. */
export function clipErrorResponse(error: unknown, fallback: string): NextResponse {
  if (error instanceof Response) return error as NextResponse;
  if (error instanceof ClipApiError || error instanceof RequestBodyError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(fallback, error instanceof Error ? error.message : error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}
