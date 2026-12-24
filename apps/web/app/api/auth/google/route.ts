import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireAuth } from "../../../../lib/auth";
import { buildGoogleOAuthUrl } from "../../../../lib/google-oauth";
import { getAppOrigin } from "../../../../lib/oauth-origin";
import { getSupabaseServiceClient } from "../../../../lib/supabase";
import { requireWorkspaceForUser } from "../../../../lib/workspaces";

/**
 * GET /api/auth/google
 *
 * Starts the Google Calendar OAuth flow. The workspace + user id travel in
 * the `state` param (echoed back by Google), validated against a CSRF nonce
 * stored in a short-lived httpOnly cookie.
 */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const { searchParams } = new URL(request.url);
    // Settings can render before the client has resolved its active workspace.
    // Resolve it server-side here so OAuth state never carries an empty UUID.
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(
      supabase,
      user.id,
      request,
      searchParams.get("workspaceId")
    );

    const nonce = crypto.randomBytes(16).toString("hex");
    const state = Buffer.from(JSON.stringify({ nonce, workspaceId: workspace.id, userId: user.id })).toString(
      "base64url"
    );

    (await cookies()).set("google_oauth_nonce", nonce, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 10 // 10 minutes
    });

    const redirectUri = `${getAppOrigin(request)}/api/auth/google/callback`;

    return NextResponse.redirect(buildGoogleOAuthUrl(state, redirectUri));
  } catch (error) {
    const origin = new URL(request.url).origin;
    return NextResponse.redirect(`${origin}/dashboard/settings?google=error`);
  }
}
