import { NextResponse } from "next/server";
import { requireAuth } from "../../../../lib/auth";
import { getSupabaseServiceClient } from "../../../../lib/supabase";
import { getWorkspaceForUser, mapWorkspaceRow, slugifyWorkspaceName } from "../../../../lib/workspaces";

type UpdateWorkspaceBody = {
  name?: string;
};

type RouteContext = {
  params: Promise<{
    workspaceId: string;
  }>;
};

export async function GET(request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const { workspaceId } = await context.params;
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await getWorkspaceForUser(supabase, workspaceId, user.id);

    if (!workspace) {
      return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
    }

    return NextResponse.json({ workspace });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to load workspace." }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const { workspaceId } = await context.params;
    const { user } = await requireAuth(request);
    const body = (await request.json()) as UpdateWorkspaceBody;
    const supabase = getSupabaseServiceClient();
    const existing = await getWorkspaceForUser(supabase, workspaceId, user.id);

    if (!existing) {
      return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
    }

    if (!body.name?.trim()) {
      return NextResponse.json({ error: "Workspace name is required." }, { status: 400 });
    }

    const name = body.name.trim();
    const { data, error } = await supabase
      .from("workspaces")
      .update({
        name,
        slug: slugifyWorkspaceName(name),
        updated_at: new Date().toISOString()
      })
      .eq("id", workspaceId)
      .eq("owner_id", user.id)
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message ?? "Failed to update workspace." }, { status: 500 });
    }

    return NextResponse.json({ workspace: mapWorkspaceRow(data) });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to update workspace." }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const { workspaceId } = await context.params;
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const existing = await getWorkspaceForUser(supabase, workspaceId, user.id);

    if (!existing) {
      return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
    }

    const { count, error: countError } = await supabase
      .from("workspaces")
      .select("*", { count: "exact", head: true })
      .eq("owner_id", user.id);

    if (countError) {
      return NextResponse.json({ error: countError.message }, { status: 500 });
    }

    if ((count ?? 0) <= 1) {
      return NextResponse.json({ error: "You must keep at least one workspace." }, { status: 400 });
    }

    const { error } = await supabase
      .from("workspaces")
      .delete()
      .eq("id", workspaceId)
      .eq("owner_id", user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to delete workspace." }, { status: 500 });
  }
}
