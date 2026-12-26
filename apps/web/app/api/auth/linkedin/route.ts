import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireAuth } from "../../../../lib/auth";
import { buildLinkedInOAuthUrl, isLinkedInConfigured } from "../../../../lib/linkedin";
import { getAppOrigin } from "../../../../lib/oauth-origin";
import { getSupabaseServiceClient } from "../../../../lib/supabase";
import { requireWorkspaceForUser } from "../../../../lib/workspaces";

/** GET /api/auth/linkedin — starts "Share on LinkedIn" OAuth (CSRF nonce in a cookie). */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    if (!isLinkedInConfigured()) {
      return NextResponse.redirect(`${new URL(request.url).origin}/dashboard/settings?linkedin=unconfigured`);
    }
    const { searchParams } = new URL(request.url);
    const workspace = await requireWorkspaceForUser(
      getSupabaseServiceClient(),
      user.id,
      request,
      searchParams.get("workspaceId")
    );

    const nonce = crypto.randomBytes(16).toString("hex");
    const state = Buffer.from(JSON.stringify({ nonce, workspaceId: workspace.id, userId: user.id })).toString(
      "base64url"
    );

    (await cookies()).set("linkedin_oauth_nonce", nonce, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 10
    });

    return NextResponse.redirect(
      buildLinkedInOAuthUrl(state, `${getAppOrigin(request)}/api/auth/linkedin/callback`)
    );
  } catch {
    return NextResponse.redirect(`${new URL(request.url).origin}/dashboard/settings?linkedin=error`);
  }
}
