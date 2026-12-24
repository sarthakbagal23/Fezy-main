import { NextResponse } from "next/server";
import { requireAuth } from "../../../../lib/auth";
import { getSupabaseServiceClient } from "../../../../lib/supabase";
import { requireWorkspaceForUser } from "../../../../lib/workspaces";

type UnsubscribeBody = {
  workspaceId?: string;
  endpoint?: string;
};

/**
 * POST /api/push/unsubscribe
 *
 * Removes a browser's push subscription from the caller's workspace.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = (await request.json()) as UnsubscribeBody;

    if (!body.endpoint) {
      return NextResponse.json({ error: "endpoint is required." }, { status: 400 });
    }

    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(
      supabase,
      user.id,
      request,
      body.workspaceId ?? null
    );

    const { error } = await supabase
      .from("push_subscriptions")
      .delete()
      .eq("workspace_id", workspace.id)
      .eq("endpoint", body.endpoint);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to unsubscribe." }, { status: 500 });
  }
}
