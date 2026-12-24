import { NextResponse } from "next/server";

/** PARKED — see /api/agent/poll. Guardian resolves connections server-side. */
export async function POST(): Promise<NextResponse> {
  return NextResponse.json(
    { error: "The Fezy desktop agent has been retired. Guardian runs in the cloud now." },
    { status: 410 }
  );
}
