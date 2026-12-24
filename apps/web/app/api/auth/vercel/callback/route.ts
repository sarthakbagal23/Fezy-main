import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAppOrigin } from "../../../../../lib/oauth-origin";
import { getSupabaseServiceClient } from "../../../../../lib/supabase";
import {
  exchangeVercelCode,
  parseVercelOAuthState,
  type VercelOAuthState
} from "../../../../../lib/vercel-oauth";
import { connectionReturnPath } from "../../../../../lib/onboarding";
import { getWorkspaceOrDefaultForUser, upsertConnection } from "../../../../../lib/workspaces";

/**
 * GET /api/auth/vercel/callback
 *
 * Vercel redirects the user here after they install the integration. We verify
 * the CSRF nonce, exchange the code for an access token, and store it
 * server-side. The specific project is chosen in the project-selection step.
 *
 * The token NEVER touches the browser.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const settingsUrl = (query: string): URL => {
    const url = new URL("/dashboard/settings", request.url);
    for (const [key, value] of new URLSearchParams(query)) {
      url.searchParams.set(key, value);
    }
    return url;
  };

  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const rawState = searchParams.get("state");
  const errorParam = searchParams.get("error");

  if (errorParam) {
    return NextResponse.redirect(settingsUrl("vercel=denied"));
  }

  if (!code || !rawState) {
    return NextResponse.redirect(settingsUrl("vercel=error"));
  }

  let state: VercelOAuthState;

  try {
    state = parseVercelOAuthState(rawState);
  } catch {
    return NextResponse.redirect(settingsUrl("vercel=error"));
  }

  const cookieStore = await cookies();
  const storedNonce = cookieStore.get("vercel_oauth_nonce")?.value;
  cookieStore.delete("vercel_oauth_nonce");

  if (!storedNonce || storedNonce !== state.nonce) {
    return NextResponse.redirect(settingsUrl("vercel=error"));
  }

  try {
    const redirectUri = `${getAppOrigin(request)}/api/auth/vercel/callback`;
    const token = await exchangeVercelCode(code, redirectUri);

    const supabase = getSupabaseServiceClient();
    const workspace = await getWorkspaceOrDefaultForUser(
      supabase, state.workspaceId, state.userId
    );

    // Store the token now; the project (projectId) is filled in during selection.
    await upsertConnection(supabase, workspace.id, "vercel", {
      token: token.accessToken,
      teamId: token.teamId,
      installationId: token.installationId
    });

    // Mid-onboarding, return to the flow rather than Settings — otherwise the
    // dashboard layout bounces the user back to the start of onboarding.
    const base = await connectionReturnPath(supabase, state.userId);
    const target = new URL(base, request.url);
    target.searchParams.set("vercel", "connected");
    target.searchParams.set("selectProject", "1");
    target.searchParams.set("workspaceId", workspace.id);

    return NextResponse.redirect(target);
  } catch (error) {
    console.error("Vercel OAuth callback error:", error);
    return NextResponse.redirect(settingsUrl("vercel=error"));
  }
}
