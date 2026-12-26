import { NextResponse } from "next/server";
import { requireAuth } from "../../../../lib/auth";
import { getSupabaseServiceClient } from "../../../../lib/supabase";
import { requireWorkspaceForUser } from "../../../../lib/workspaces";

/** DELETE /api/post/:id — cancels a post that hasn't gone out yet. */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const { id } = await context.params;
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);
    const { data, error } = await supabase
      .from("scheduled_posts")
      .update({ status: "cancelled" })
      .eq("id", id)
      .eq("workspace_id", workspace.id)
      .eq("status", "pending")
      .select("id");
    if (error) throw new Error(error.message);
    if (!data?.length) return NextResponse.json({ error: "That post already went out or was cancelled." }, { status: 409 });
    return NextResponse.json({ cancelled: true });
  } catch (error) {
    if (error instanceof Response) return error as NextResponse;
    return NextResponse.json({ error: "Couldn't cancel." }, { status: 500 });
  }
}
