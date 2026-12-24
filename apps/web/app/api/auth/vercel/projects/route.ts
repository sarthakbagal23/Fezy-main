import { NextResponse } from "next/server";
import { requireAuth } from "../../../../../lib/auth";
import { getSupabaseServiceClient } from "../../../../../lib/supabase";
import { listVercelProjects } from "../../../../../lib/vercel-oauth";
import {
  decryptConnectionConfig,
  listConnectionsForWorkspace,
  requireWorkspaceForUser,
  upsertConnection
} from "../../../../../lib/workspaces";

type VercelConfig = {
  token?: string;
  teamId?: string | null;
  projectId?: string;
  projectName?: string;
  [key: string]: unknown;
};

type SelectProjectBody = {
  workspaceId?: string;
  projectId: string;
  projectName?: string;
};

async function loadVercelConfig(
  supabase: ReturnType<typeof getSupabaseServiceClient>,
  workspaceId: string
): Promise<VercelConfig | null> {
  const connections = await listConnectionsForWorkspace(supabase, workspaceId);
  const vercel = connections.find((c) => c.provider === "vercel");

  return vercel
    ? (decryptConnectionConfig("vercel", vercel.config) as VercelConfig)
    : null;
}

/**
 * GET /api/auth/vercel/projects
 *
 * Lists the Vercel projects accessible by the stored token (read server-side).
 */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);
    const config = await loadVercelConfig(supabase, workspace.id);

    if (!config?.token) {
      return NextResponse.json({ error: "Vercel is not connected." }, { status: 400 });
    }

    const projects = await listVercelProjects(config.token, config.teamId ?? null);

    return NextResponse.json({
      projects,
      selectedProjectId: config.projectId ?? null
    });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to load Vercel projects." }, { status: 500 });
  }
}

/**
 * POST /api/auth/vercel/projects
 *
 * Saves the chosen project id into the stored Vercel connection.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = (await request.json()) as SelectProjectBody;

    if (!body.projectId) {
      return NextResponse.json({ error: "projectId is required." }, { status: 400 });
    }

    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(
      supabase,
      user.id,
      request,
      body.workspaceId ?? null
    );
    const config = await loadVercelConfig(supabase, workspace.id);

    if (!config?.token) {
      return NextResponse.json({ error: "Vercel is not connected." }, { status: 400 });
    }

    const connection = await upsertConnection(supabase, workspace.id, "vercel", {
      ...config,
      projectId: body.projectId,
      projectName: body.projectName?.trim() || body.projectId
    });

    return NextResponse.json({
      connection: {
        id: connection.id,
        provider: connection.provider,
        projectId: body.projectId
      }
    });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save project." },
      { status: 500 }
    );
  }
}
