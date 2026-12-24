import { NextResponse } from "next/server";
import { requireAuth } from "../../../../lib/auth";
import { logOnboardingEvent } from "../../../../lib/onboarding";
import { getSupabaseServiceClient } from "../../../../lib/supabase";
import { requireWorkspaceForUser } from "../../../../lib/workspaces";

/** Events the flow is allowed to report — an allowlist keeps the funnel legible. */
const EVENTS = new Set([
  "started",
  "step_viewed",
  "step_completed",
  "skipped",
  "idea_submitted",
  "template_selected",
  "site_created",
  "site_failed",
  "site_retried",
  "push_granted",
  "push_denied",
  "connect_opened",
  "completed",
  "replayed"
]);

/**
 * POST /api/onboarding/events — step-level funnel telemetry.
 *
 * Always answers 200: a rejected analytics call must never surface as an error
 * in the flow being measured.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = (await request.json()) as {
      step?: string;
      event?: string;
      meta?: Record<string, unknown>;
    };

    if (!body.event || !EVENTS.has(body.event)) {
      return NextResponse.json({ ok: false, ignored: "unknown event" });
    }

    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);

    await logOnboardingEvent(
      supabase,
      workspace.id,
      user.id,
      body.step ?? "unknown",
      body.event,
      body.meta ?? {}
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ ok: false });
  }
}
