import { NextResponse } from "next/server";

/** PARKED — see /api/agent/poll. Tasks execute inline in POST /api/tasks. */
export async function POST(): Promise<NextResponse> {
  return NextResponse.json(
    { error: "The Fezy desktop agent has been retired. Tasks run in the cloud now." },
    { status: 410 }
  );
}
