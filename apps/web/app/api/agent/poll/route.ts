import { NextResponse } from "next/server";

/**
 * PARKED — the local-agent transport is retired. Tasks now execute inline in
 * POST /api/tasks and Guardian runs server-side via /api/cron/guardian.
 * The agent codebase (apps/agent) is kept for future local-machine skills;
 * revive this route alongside it if that day comes.
 */
export async function POST(): Promise<NextResponse> {
  return NextResponse.json(
    { error: "The Fezy desktop agent has been retired. Tasks run in the cloud now." },
    { status: 410 }
  );
}
