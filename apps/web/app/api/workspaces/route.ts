import { NextResponse } from "next/server";
import { requireAuth } from "../../../lib/auth";
import { getSupabaseServiceClient } from "../../../lib/supabase";
import {
  createWorkspace,
  listWorkspacesForUser,
  mapWorkspaceRow,
  requireWorkspaceForUser
} from "../../../lib/workspaces";

type CreateWorkspaceBody = {
  name?: string;
};

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);
    const workspaces = await listWorkspacesForUser(supabase, user.id);

    return NextResponse.json({
      workspaces,
      activeWorkspaceId: workspace.id
    });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to load workspaces." }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = (await request.json()) as CreateWorkspaceBody;

    if (!body.name?.trim()) {
      return NextResponse.json({ error: "Workspace name is required." }, { status: 400 });
    }

    const supabase = getSupabaseServiceClient();
    const workspace = await createWorkspace(supabase, user.id, body.name.trim());

    return NextResponse.json({ workspace }, { status: 201 });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create workspace." },
      { status: 500 }
    );
  }
}
