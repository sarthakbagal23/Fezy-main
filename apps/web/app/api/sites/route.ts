import { NextResponse } from "next/server";
import { requireAuth } from "../../../lib/auth";
import { deleteSite, listSites } from "../../../lib/sites";
import { getSupabaseServiceClient } from "../../../lib/supabase";
import { requireWorkspaceForUser } from "../../../lib/workspaces";

/**
 * GET /api/sites — sites Muse built for this workspace, newest first.
 */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);

    return NextResponse.json({ sites: await listSites(supabase, workspace.id) });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to load sites." }, { status: 500 });
  }
}

type DeleteBody = {
  siteId?: string;
};

/**
 * DELETE /api/sites — stops tracking a site.
 *
 * The case this exists for: the user deletes the repo, the deployment 404s,
 * and Guardian keeps reporting a site that is gone on purpose. Removing it
 * here ends the monitoring and clears the findings it already raised.
 */
export async function DELETE(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = (await request.json().catch(() => ({}))) as DeleteBody;
    const siteId = body.siteId?.trim();

    if (!siteId) {
      return NextResponse.json({ error: "siteId is required." }, { status: 400 });
    }

    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);

    // Scoped to the caller's workspace, so an id from another workspace reads
    // as "not found" rather than deleting someone else's site.
    const site = await deleteSite(supabase, workspace.id, siteId);

    if (!site) {
      return NextResponse.json({ error: "Site not found." }, { status: 404 });
    }

    return NextResponse.json({ site });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to delete site." }, { status: 500 });
  }
}
