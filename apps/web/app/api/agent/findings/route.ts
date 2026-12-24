import { NextResponse } from "next/server";

/**
 * PARKED — see /api/agent/poll. Findings reconciliation lives in
 * lib/guardian.ts and is driven by /api/cron/guardian.
 */
export async function POST(): Promise<NextResponse> {
  return NextResponse.json(
    { error: "The Fezy desktop agent has been retired. Guardian runs in the cloud now." },
    { status: 410 }
  );
}
