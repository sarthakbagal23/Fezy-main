import type { ConnectionProvider } from "@muse/shared";
import { CONNECTION_PROVIDERS } from "@muse/shared";
import { NextResponse } from "next/server";
import { requireAuth } from "../../../../../lib/auth";
import { getSupabaseServiceClient } from "../../../../../lib/supabase";
import {
  deleteConnection,
  getWorkspaceForUser,
  listConnectionsForWorkspace,
  sanitizeConnectionForClient,
  upsertConnection
} from "../../../../../lib/workspaces";

type RouteContext = {
  params: Promise<{
    workspaceId: string;
  }>;
};

type UpsertConnectionBody = {
  provider?: ConnectionProvider;
  config?: Record<string, unknown>;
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

    const connections = await listConnectionsForWorkspace(supabase, workspace.id);

    return NextResponse.json({
      connections: connections.map(sanitizeConnectionForClient)
    });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to load connections." }, { status: 500 });
  }
}

export async function PUT(request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const { workspaceId } = await context.params;
    const { user } = await requireAuth(request);
    const body = (await request.json()) as UpsertConnectionBody;
    const supabase = getSupabaseServiceClient();
    const workspace = await getWorkspaceForUser(supabase, workspaceId, user.id);

    if (!workspace) {
      return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
    }

    if (!body.provider || !CONNECTION_PROVIDERS.includes(body.provider)) {
      return NextResponse.json({ error: "Invalid connection provider." }, { status: 400 });
    }

    if (!body.config || typeof body.config !== "object") {
      return NextResponse.json({ error: "Connection config is required." }, { status: 400 });
    }

    const connection = await upsertConnection(
      supabase,
      workspace.id,
      body.provider,
      body.config
    );

    return NextResponse.json({ connection: sanitizeConnectionForClient(connection) });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save connection." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const { workspaceId } = await context.params;
    const { user } = await requireAuth(request);
    const { searchParams } = new URL(request.url);
    const provider = searchParams.get("provider") as ConnectionProvider | null;
    const supabase = getSupabaseServiceClient();
    const workspace = await getWorkspaceForUser(supabase, workspaceId, user.id);

    if (!workspace) {
      return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
    }

    if (!provider || !CONNECTION_PROVIDERS.includes(provider)) {
      return NextResponse.json({ error: "Invalid connection provider." }, { status: 400 });
    }

    await deleteConnection(supabase, workspace.id, provider);

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to delete connection." }, { status: 500 });
  }
}
