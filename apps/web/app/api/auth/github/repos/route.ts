import { NextResponse } from "next/server";
import { requireAuth } from "../../../../../lib/auth";
import { listUserRepos } from "../../../../../lib/github-oauth";
import { getSupabaseServiceClient } from "../../../../../lib/supabase";
import {
  decryptConnectionConfig,
  getWorkspaceForUser,
  listConnectionsForWorkspace,
  requireWorkspaceForUser,
  upsertConnection
} from "../../../../../lib/workspaces";

type SelectReposBody = {
  workspaceId?: string;
  selectedRepos: string[]; // "owner/repo" strings
};

/**
 * GET /api/auth/github/repos
 *
 * Returns the list of repositories accessible by the stored GitHub token.
 * The token is read server-side from the connections table and never
 * forwarded to the browser.
 */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);
    const connections = await listConnectionsForWorkspace(supabase, workspace.id);
    const github = connections.find((c) => c.provider === "github");

    if (!github) {
      return NextResponse.json({ error: "GitHub is not connected." }, { status: 400 });
    }

    const githubConfig = decryptConnectionConfig("github", github.config);
    const accessToken = githubConfig.accessToken;

    if (typeof accessToken !== "string" || !accessToken) {
      return NextResponse.json({ error: "GitHub token is missing." }, { status: 400 });
    }

    const repos = await listUserRepos(accessToken);
    const selectedRepos = Array.isArray(githubConfig.selectedRepos)
      ? (githubConfig.selectedRepos as string[])
      : [];

    return NextResponse.json({
      repos: repos.map((repo) => ({
        fullName: repo.full_name,
        name: repo.name,
        owner: repo.owner.login,
        private: repo.private,
        description: repo.description ?? null,
        updatedAt: repo.updated_at
      })),
      selectedRepos,
      githubLogin: github.config.githubLogin ?? null
    });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to load repositories." }, { status: 500 });
  }
}

/**
 * POST /api/auth/github/repos
 *
 * Saves the user's selected repositories to the workspace's GitHub connection.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = (await request.json()) as SelectReposBody;

    if (!Array.isArray(body.selectedRepos)) {
      return NextResponse.json({ error: "selectedRepos must be an array." }, { status: 400 });
    }

    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(
      supabase,
      user.id,
      request,
      body.workspaceId ?? null
    );
    const connections = await listConnectionsForWorkspace(supabase, workspace.id);
    const github = connections.find((c) => c.provider === "github");

    if (!github) {
      return NextResponse.json({ error: "GitHub is not connected." }, { status: 400 });
    }

    // Merge selectedRepos into the existing config (preserve token + login)
    await upsertConnection(supabase, workspace.id, "github", {
      ...github.config,
      selectedRepos: body.selectedRepos
    });

    return NextResponse.json({ ok: true, selectedRepos: body.selectedRepos });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to save repository selection." }, { status: 500 });
  }
}
