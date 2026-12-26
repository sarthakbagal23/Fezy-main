import { NextResponse } from "next/server";
import { requireAuth } from "../../../lib/auth";
import { getWorkspaceStats } from "../../../lib/site-stats";
import { getSupabaseServiceClient } from "../../../lib/supabase";
import { requireWorkspaceForUser } from "../../../lib/workspaces";

export const maxDuration = 30;

/**
 * GET /api/stats — signups, views and link clicks for the workspace.
 *
 * Deliberately outside the daily message and action limits: no model is
 * called, and checking your numbers shouldn't use up what you build with.
 */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);
    return NextResponse.json(await getWorkspaceStats(supabase, workspace.id));
  } catch (error) {
    if (error instanceof Response) return error as NextResponse;
    return NextResponse.json({ error: "Couldn't load your numbers." }, { status: 500 });
  }
}
