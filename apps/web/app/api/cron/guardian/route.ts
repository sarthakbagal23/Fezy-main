import { NextResponse } from "next/server";
import { isAuthorizedCronRequest, runGuardianSweep } from "../../../../lib/guardian";
import { getSupabaseServiceClient } from "../../../../lib/supabase";

// A sweep is sequential across workspaces — give it the full window.
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * GET/POST /api/cron/guardian
 *
 * Runs the Guardian sweep for every connected workspace. Fired by:
 *   - the GitHub Actions pinger (~every 5 minutes), and
 *   - a daily Vercel cron as backstop.
 *
 * Both authenticate with `Authorization: Bearer ${CRON_SECRET}` — Vercel adds
 * that header to cron invocations automatically when CRON_SECRET is set.
 */
async function handle(request: Request): Promise<NextResponse> {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin;
    const supabase = getSupabaseServiceClient();
    const results = await runGuardianSweep(supabase, appUrl);

    const failed = results.filter((r) => r.error);
    const summary = {
      workspaces: results.length,
      failed: failed.length,
      newlyOpen: results.reduce((sum, r) => sum + r.newlyOpen, 0),
      results
    };

    console.log(
      `Guardian sweep: ${results.length} workspace(s), ${failed.length} failed, ` +
        `${summary.newlyOpen} new finding(s)`
    );

    // If every workspace failed, the sweep did nothing — report it as an error
    // so the cron pinger surfaces it instead of reporting a healthy 200.
    if (results.length > 0 && failed.length === results.length) {
      return NextResponse.json({ ok: false, ...summary }, { status: 500 });
    }

    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    console.error("Guardian sweep failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Guardian sweep failed." }, { status: 500 });
  }
}

export async function GET(request: Request): Promise<NextResponse> {
  return handle(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  return handle(request);
}
