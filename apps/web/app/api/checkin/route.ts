import { NextResponse } from "next/server";
import { requireAuth } from "../../../lib/auth";
import {
  composeCheckin,
  readCheckinPreference,
  statsWithTimeout,
  writeCheckinPreference,
  type CheckinMessage
} from "../../../lib/checkin";
import { getWorkspaceStats } from "../../../lib/site-stats";
import { getSupabaseServiceClient } from "../../../lib/supabase";
import { requireWorkspaceForUser } from "../../../lib/workspaces";

export const maxDuration = 30;
export const dynamic = "force-dynamic";

/**
 * GET /api/checkin: whether weekly check-ins are on, and the message that would
 * be sent right now. Reading it sends nothing.
 */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);

    const preference = await readCheckinPreference(supabase, workspace.id);
    let preview: CheckinMessage | null = null;
    let previewFailed = false;

    try {
      preview = composeCheckin(await statsWithTimeout(getWorkspaceStats(supabase, workspace.id)));
    } catch (error) {
      previewFailed = true;
      console.error("Check-in preview failed:", error instanceof Error ? error.message : error);
    }

    return NextResponse.json({
      ...preference,
      preview,
      previewFailed,
      channels: {
        email: Boolean(process.env.RESEND_API_KEY),
        push: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)
      }
    });
  } catch (error) {
    if (error instanceof Response) return error as NextResponse;
    return NextResponse.json({ error: "Failed to load the weekly check-in." }, { status: 500 });
  }
}

/** PUT /api/checkin { enabled }: turns the weekly check-in on or off. */
export async function PUT(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = (await request.json().catch(() => null)) as { enabled?: unknown } | null;

    if (typeof body?.enabled !== "boolean") {
      return NextResponse.json({ error: "enabled must be true or false." }, { status: 400 });
    }

    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);

    if (!(await writeCheckinPreference(supabase, workspace.id, body.enabled))) {
      return NextResponse.json({ error: "Weekly check-ins aren't set up on this server yet." }, { status: 503 });
    }

    return NextResponse.json({ enabled: body.enabled });
  } catch (error) {
    if (error instanceof Response) return error as NextResponse;
    return NextResponse.json({ error: "Failed to save the weekly check-in setting." }, { status: 500 });
  }
}
