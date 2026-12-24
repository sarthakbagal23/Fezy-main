import { NextResponse } from "next/server";
import { requireAuth } from "../../../lib/auth";
import { getSupabaseServiceClient } from "../../../lib/supabase";
import { fetchAnalytics } from "../../../lib/vercel-analytics";
import {
  listConnectionsForWorkspace,
  mapConnectionsForAgent,
  requireWorkspaceForUser
} from "../../../lib/workspaces";

// Five upstream calls to Vercel; give them room beyond the 10s default.
export const maxDuration = 30;

/**
 * GET /api/analytics
 *
 * Vercel Web Analytics for the connected project. Answers `connected: false`
 * rather than an error when Vercel isn't linked, so the dashboard can simply
 * not render the panel.
 */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);

    const connections = mapConnectionsForAgent(
      await listConnectionsForWorkspace(supabase, workspace.id)
    );
    const vercel = connections.vercel;

    if (!vercel?.token || !vercel.projectId) {
      return NextResponse.json({ connected: false });
    }

    const { searchParams } = new URL(request.url);
    const days = Math.min(30, Math.max(1, Number(searchParams.get("days") ?? 7)));

    const analytics = await fetchAnalytics(
      { token: vercel.token, projectId: vercel.projectId, teamId: vercel.teamId },
      days
    );

    return NextResponse.json({ connected: true, ...analytics });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to load analytics." }, { status: 500 });
  }
}
