import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  exchangeLinkedInCode,
  getLinkedInProfile,
  parseLinkedInOAuthState,
  type LinkedInOAuthState
} from "../../../../../lib/linkedin";
import { getAppOrigin } from "../../../../../lib/oauth-origin";
import { getSupabaseServiceClient } from "../../../../../lib/supabase";
import { getWorkspaceOrDefaultForUser, upsertConnection } from "../../../../../lib/workspaces";

/** GET /api/auth/linkedin/callback — verifies the nonce, stores the token (encrypted), returns to Settings. */
export async function GET(request: Request): Promise<NextResponse> {
  const settingsUrl = (query: string): URL => {
    const url = new URL("/dashboard/settings", request.url);
    for (const [key, value] of new URLSearchParams(query)) url.searchParams.set(key, value);
    return url;
  };

  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const rawState = searchParams.get("state");

  if (searchParams.get("error")) return NextResponse.redirect(settingsUrl("linkedin=denied"));
  if (!code || !rawState) return NextResponse.redirect(settingsUrl("linkedin=error"));

  let state: LinkedInOAuthState;
  try {
    state = parseLinkedInOAuthState(rawState);
  } catch {
    return NextResponse.redirect(settingsUrl("linkedin=error"));
  }

  const cookieStore = await cookies();
  const storedNonce = cookieStore.get("linkedin_oauth_nonce")?.value;
  cookieStore.delete("linkedin_oauth_nonce");
  if (!storedNonce || storedNonce !== state.nonce) return NextResponse.redirect(settingsUrl("linkedin=error"));

  try {
    const tokens = await exchangeLinkedInCode(code, `${getAppOrigin(request)}/api/auth/linkedin/callback`);
    const profile = await getLinkedInProfile(tokens.accessToken);
    const supabase = getSupabaseServiceClient();
    const workspace = await getWorkspaceOrDefaultForUser(supabase, state.workspaceId, state.userId);

    await upsertConnection(supabase, workspace.id, "linkedin", {
      accessToken: tokens.accessToken,
      expiresAt: tokens.expiresAt,
      memberId: profile.memberId,
      name: profile.name
    });

    const target = settingsUrl("linkedin=connected");
    target.searchParams.set("workspaceId", workspace.id);
    return NextResponse.redirect(target);
  } catch (error) {
    console.error("LinkedIn OAuth callback error:", error instanceof Error ? error.message : error);
    return NextResponse.redirect(settingsUrl("linkedin=error"));
  }
}
