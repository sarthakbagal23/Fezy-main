import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireAuth } from "../../../../lib/auth";
import { buildGitHubOAuthUrl } from "../../../../lib/github-oauth";
import { getSupabaseServiceClient } from "../../../../lib/supabase";
import { requireWorkspaceForUser } from "../../../../lib/workspaces";

/**
 * GET /api/auth/github
 *
 * Initiates the GitHub OAuth flow. The user's workspace ID is embedded in
 * the `state` parameter so we can associate the token after the callback.
 * The raw state value is also stored in a short-lived cookie for CSRF
 * validation in the callback handler.
 */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const { searchParams } = new URL(request.url);
    const workspace = await requireWorkspaceForUser(
      getSupabaseServiceClient(), user.id, request, searchParams.get("workspaceId")
    );

    const nonce = crypto.randomBytes(16).toString("hex");
    const state = Buffer.from(JSON.stringify({ nonce, workspaceId: workspace.id, userId: user.id })).toString(
      "base64url"
    );

    // Store nonce in a short-lived cookie for CSRF validation
    (await cookies()).set("github_oauth_nonce", nonce, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 10 // 10 minutes
    });

    const redirectUrl = buildGitHubOAuthUrl(state);

    return NextResponse.redirect(redirectUrl);
  } catch (error) {
    const origin = new URL(request.url).origin;
    return NextResponse.redirect(`${origin}/dashboard/settings?github=error`);
  }
}
