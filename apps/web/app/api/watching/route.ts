import { listRestTables } from "@muse/skills";
import { NextResponse } from "next/server";
import { requireAuth } from "../../../lib/auth";
import { listSites } from "../../../lib/sites";
import { getSupabaseServiceClient } from "../../../lib/supabase";
import {
  listConnectionsForWorkspace,
  mapConnectionsForAgent,
  requireWorkspaceForUser
} from "../../../lib/workspaces";

/**
 * GET /api/watching
 *
 * What Guardian is actually watching for this workspace, as real counts. The
 * "all clear" state is the emotional core of the product — it has to show
 * evidence of work being done, not just the absence of problems, so every
 * number here is measured rather than asserted.
 */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);

    const [rawConnections, sites] = await Promise.all([
      listConnectionsForWorkspace(supabase, workspace.id),
      listSites(supabase, workspace.id)
    ]);

    const connections = mapConnectionsForAgent(rawConnections);

    // Tables come from PostgREST's own description of the project — service role
    // key only, so this doesn't depend on the Management API token being valid.
    let tables = 0;

    if (connections.supabase?.url && connections.supabase.serviceRoleKey) {
      const names = await listRestTables({
        url: connections.supabase.url,
        serviceRoleKey: connections.supabase.serviceRoleKey,
        accessToken: connections.supabase.accessToken ?? ""
      });
      tables = names.length;
    }

    const liveSites = sites.filter((site) => site.siteUrl);

    // Deploy targets Guardian pings: the connected Vercel project, plus each
    // Muse-built site (every one is its own project).
    const deployments =
      (connections.vercel?.projectId ? 1 : 0) +
      sites.filter((site) => site.vercelProjectId).length;

    const { data: ws } = await supabase
      .from("workspaces")
      .select("guardian_last_checked_at")
      .eq("id", workspace.id)
      .maybeSingle<{ guardian_last_checked_at: string | null }>();

    return NextResponse.json({
      tables,
      deployments,
      sites: liveSites.length,
      repos: connections.github?.selectedRepos?.length ?? 0,
      connected: {
        github: Boolean(connections.github),
        supabase: Boolean(connections.supabase),
        vercel: Boolean(connections.vercel),
        googleCalendar: Boolean(connections.googleCalendar)
      },
      lastCheckedAt: ws?.guardian_last_checked_at ?? null
    });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to load watch summary." }, { status: 500 });
  }
}
