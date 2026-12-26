import { NextResponse } from "next/server";
import { requireAuth } from "../../../lib/auth";
import { getSupabaseServiceClient } from "../../../lib/supabase";
import { requireWorkspaceForUser } from "../../../lib/workspaces";

const MAKERS = ["site-launcher", "carousel-maker", "launch-video", "viral-reel"];

/** GET /api/drafts — the things Fezy has made in this workspace, newest first. */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);

    const { data, error } = await supabase
      .from("tasks")
      .select("id, skill, action, params, result, created_at")
      .eq("workspace_id", workspace.id)
      .eq("status", "complete")
      .in("skill", MAKERS)
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) throw new Error(error.message);
    return NextResponse.json({ drafts: data ?? [] });
  } catch (error) {
    if (error instanceof Response) return error as NextResponse;
    return NextResponse.json({ error: "Failed to load drafts." }, { status: 500 });
  }
}
