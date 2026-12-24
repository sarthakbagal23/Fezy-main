import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { connectionReturnPath } from "../../../../../lib/onboarding";
import { getSupabaseServiceClient } from "../../../../../lib/supabase";
import {
  exchangeCodeForToken,
  getGitHubUser,
  parseOAuthState,
  type GitHubOAuthState
} from "../../../../../lib/github-oauth";
import { getWorkspaceOrDefaultForUser, upsertConnection } from "../../../../../lib/workspaces";

/**
 * GET /api/auth/github/callback
 *
 * GitHub redirects the user here after they authorize the OAuth App.
 * We exchange the code for an access token, store it server-side in the
 * `connections` table, and redirect the user to repo selection.
 *
 * The access token is NEVER sent to the browser.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const rawState = searchParams.get("state");
  const errorParam = searchParams.get("error");

  // User denied access
  if (errorParam) {
    return NextResponse.redirect(new URL("/dashboard/settings?github=denied", request.url));
  }

  if (!code || !rawState) {
    return NextResponse.redirect(new URL("/dashboard/settings?github=error", request.url));
  }

  let state: GitHubOAuthState;

  try {
    state = parseOAuthState(rawState);
  } catch {
    return NextResponse.redirect(new URL("/dashboard/settings?github=error", request.url));
  }

  // CSRF check — verify nonce from cookie matches what's in the state
  const cookieStore = await cookies();
  const storedNonce = cookieStore.get("github_oauth_nonce")?.value;

  if (!storedNonce || storedNonce !== state.nonce) {
    return NextResponse.redirect(new URL("/dashboard/settings?github=error", request.url));
  }

  // Clear the nonce cookie
  cookieStore.delete("github_oauth_nonce");

  try {
    // Exchange code for access token (server-to-server — token never touches the browser)
    const accessToken = await exchangeCodeForToken(code);

    // Fetch the GitHub user to get their login for display purposes
    const githubUser = await getGitHubUser(accessToken);

    const supabase = getSupabaseServiceClient();

    const workspace = await getWorkspaceOrDefaultForUser(
      supabase, state.workspaceId, state.userId
    );

    // Store the token server-side. The config includes the GitHub login for UI display.
    await upsertConnection(supabase, workspace.id, "github", {
      accessToken,
      githubLogin: githubUser.login,
      githubAvatarUrl: githubUser.avatar_url,
      selectedRepos: [] // populated after repo selection
    });

    // Redirect to repo selection — workspaceId passed as query param for the UI.
    // Mid-onboarding this returns to the flow instead of Settings.
    const base = await connectionReturnPath(supabase, state.userId);
    const redirectUrl = new URL(base, request.url);
    redirectUrl.searchParams.set("github", "connected");
    redirectUrl.searchParams.set("workspaceId", workspace.id);
    redirectUrl.searchParams.set("selectRepos", "1");

    return NextResponse.redirect(redirectUrl);
  } catch (error) {
    console.error("GitHub OAuth callback error:", error);
    return NextResponse.redirect(new URL("/dashboard/settings?github=error", request.url));
  }
}
