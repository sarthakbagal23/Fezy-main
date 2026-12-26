import { NextResponse } from "next/server";
import { runCheckinSweep } from "../../../../lib/checkin";
import { isAuthorizedCronRequest } from "../../../../lib/guardian";
import { getSupabaseServiceClient } from "../../../../lib/supabase";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * GET/POST /api/cron/checkin
 *
 * Sends the weekly check-in to every workspace that turned it on. Fired weekly
 * by Vercel Cron, which adds `Authorization: Bearer ${CRON_SECRET}`. Safe to
 * call again: a workspace gets at most one message every six days.
 */
async function handle(request: Request): Promise<NextResponse> {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin;
    const summary = await runCheckinSweep(getSupabaseServiceClient(), appUrl);

    console.log("Check-in sweep:", JSON.stringify(summary));

    // Every workspace failing means the run did nothing: don't report success.
    const ok = !(summary.workspaces > 0 && summary.failed === summary.workspaces);
    return NextResponse.json({ ok, ...summary }, { status: ok ? 200 : 500 });
  } catch (error) {
    console.error("Check-in sweep failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Check-in sweep failed." }, { status: 500 });
  }
}

export async function GET(request: Request): Promise<NextResponse> {
  return handle(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  return handle(request);
}
