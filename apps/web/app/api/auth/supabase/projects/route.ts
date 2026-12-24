import { NextResponse } from "next/server";
import { requireAuth } from "../../../../../lib/auth";
import { getSupabaseServiceClient } from "../../../../../lib/supabase";
import {
  ensureFreshSupabaseToken,
  type SupabaseConnectionConfig
} from "../../../../../lib/supabase-connection";
import {
  getServiceRoleKey,
  listSupabaseProjects,
  projectUrlFromRef
} from "../../../../../lib/supabase-oauth";
import {
  decryptConnectionConfig,
  listConnectionsForWorkspace,
  requireWorkspaceForUser,
  upsertConnection
} from "../../../../../lib/workspaces";

type SelectProjectBody = {
  workspaceId?: string;
  projectRef: string;
  projectName?: string;
};

async function loadSupabaseConfig(
  supabase: ReturnType<typeof getSupabaseServiceClient>,
  workspaceId: string
): Promise<SupabaseConnectionConfig | null> {
  const connections = await listConnectionsForWorkspace(supabase, workspaceId);
  const supabaseConn = connections.find((c) => c.provider === "supabase");

  return supabaseConn
    ? (decryptConnectionConfig("supabase", supabaseConn.config) as SupabaseConnectionConfig)
    : null;
}

/**
 * GET /api/auth/supabase/projects
 *
 * Lists the projects accessible by the stored Supabase OAuth token. The token
 * is read server-side and refreshed if needed; it never reaches the browser.
 */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);
    const config = await loadSupabaseConfig(supabase, workspace.id);

    if (!config?.accessToken) {
      return NextResponse.json({ error: "Supabase is not connected." }, { status: 400 });
    }

    const { accessToken } = await ensureFreshSupabaseToken(supabase, workspace.id, config);
    const projects = await listSupabaseProjects(accessToken);

    return NextResponse.json({
      projects: projects.map((project) => ({
        ref: project.id,
        name: project.name,
        region: project.region
      })),
      selectedRef: config.projectRef ?? null
    });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to load Supabase projects." }, { status: 500 });
  }
}

/**
 * POST /api/auth/supabase/projects
 *
 * Saves the chosen project: derives the project URL, reveals the service_role
 * key via the Management API, and merges everything into the stored connection.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = (await request.json()) as SelectProjectBody;

    if (!body.projectRef) {
      return NextResponse.json({ error: "projectRef is required." }, { status: 400 });
    }

    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(
      supabase,
      user.id,
      request,
      body.workspaceId ?? null
    );
    const config = await loadSupabaseConfig(supabase, workspace.id);

    if (!config?.accessToken) {
      return NextResponse.json({ error: "Supabase is not connected." }, { status: 400 });
    }

    const { accessToken, config: freshConfig } = await ensureFreshSupabaseToken(
      supabase,
      workspace.id,
      config
    );

    const url = projectUrlFromRef(body.projectRef);

    // Reading the secret key needs Owner/Admin rights on the org. If it fails,
    // still save the project: the OAuth access token powers the Management API
    // and every Guardian database check. The normal OAuth path stays complete
    // rather than asking people for a sensitive key as a second setup step.
    let serviceRoleKey: string | null = null;

    try {
      serviceRoleKey = await getServiceRoleKey(accessToken, body.projectRef);
    } catch (error) {
      console.error(
        "Supabase key reveal failed; continuing with the OAuth connection:",
        error instanceof Error ? error.message : error
      );
    }

    const connection = await upsertConnection(supabase, workspace.id, "supabase", {
      ...freshConfig,
      projectRef: body.projectRef,
      projectName: body.projectName?.trim() || body.projectRef,
      url,
      ...(serviceRoleKey ? { serviceRoleKey } : {})
    });

    return NextResponse.json({
      connection: {
        id: connection.id,
        provider: connection.provider,
        projectRef: body.projectRef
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
