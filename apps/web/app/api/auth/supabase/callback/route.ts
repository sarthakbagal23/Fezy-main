import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAppOrigin } from "../../../../../lib/oauth-origin";
import { connectionReturnPath } from "../../../../../lib/onboarding";
import { getSupabaseServiceClient } from "../../../../../lib/supabase";
import {
  exchangeSupabaseCode,
  parseSupabaseOAuthState,
  type SupabaseOAuthState
} from "../../../../../lib/supabase-oauth";
import { getWorkspaceOrDefaultForUser, upsertConnection } from "../../../../../lib/workspaces";

/**
 * GET /api/auth/supabase/callback
 *
 * Supabase redirects the user here after they authorize. We verify the CSRF
 * nonce, exchange the code (with the PKCE verifier from the cookie) for an
 * access + refresh token, and store those tokens server-side. The project isn't
 * known yet, so we redirect to the settings page with `selectProject=1` to let
 * the user pick which project this workspace should manage.
 *
 * Tokens NEVER touch the browser.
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
    return NextResponse.redirect(settingsUrl("supabase=denied"));
  }

  if (!code || !rawState) {
    return NextResponse.redirect(settingsUrl("supabase=error"));
  }

  let state: SupabaseOAuthState;

  try {
    state = parseSupabaseOAuthState(rawState);
  } catch {
    return NextResponse.redirect(settingsUrl("supabase=error"));
  }

  // Verify CSRF nonce + recover the PKCE verifier from the cookie.
  const cookieStore = await cookies();
  const rawCookie = cookieStore.get("supabase_oauth")?.value;
  cookieStore.delete("supabase_oauth");

  if (!rawCookie) {
    return NextResponse.redirect(settingsUrl("supabase=error"));
  }

  let verifier: string;

  try {
    const parsed = JSON.parse(Buffer.from(rawCookie, "base64url").toString("utf8")) as {
      nonce?: string;
      verifier?: string;
    };

    if (!parsed.nonce || parsed.nonce !== state.nonce || !parsed.verifier) {
      return NextResponse.redirect(settingsUrl("supabase=error"));
    }

    verifier = parsed.verifier;
  } catch {
    return NextResponse.redirect(settingsUrl("supabase=error"));
  }

  try {
    const redirectUri = `${getAppOrigin(request)}/api/auth/supabase/callback`;
    const tokens = await exchangeSupabaseCode(code, verifier, redirectUri);

    const supabase = getSupabaseServiceClient();
    const workspace = await getWorkspaceOrDefaultForUser(
      supabase, state.workspaceId, state.userId
    );

    // Store the OAuth tokens now; the project (url + service role key) is filled
    // in during the project-selection step.
    await upsertConnection(supabase, workspace.id, "supabase", {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: tokens.expiresAt
    });

    // Mid-onboarding, return to the flow rather than Settings — otherwise the
    // dashboard layout bounces the user back to the start of onboarding.
    const base = await connectionReturnPath(supabase, state.userId);
    const target = new URL(base, request.url);
    target.searchParams.set("supabase", "connected");
    target.searchParams.set("selectProject", "1");
    target.searchParams.set("workspaceId", workspace.id);

    return NextResponse.redirect(target);
  } catch (error) {
    console.error("Supabase OAuth callback error:", error);
    return NextResponse.redirect(settingsUrl("supabase=error"));
  }
}
