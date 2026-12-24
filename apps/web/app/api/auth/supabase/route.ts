import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireAuth } from "../../../../lib/auth";
import { getAppOrigin } from "../../../../lib/oauth-origin";
import { getSupabaseServiceClient } from "../../../../lib/supabase";
import { buildSupabaseOAuthUrl, createPkcePair } from "../../../../lib/supabase-oauth";
import { requireWorkspaceForUser } from "../../../../lib/workspaces";

/**
 * GET /api/auth/supabase
 *
 * Initiates the Supabase OAuth (Management API) flow. PKCE is required by the
 * Supabase OAuth server, so we generate a verifier/challenge pair here and
 * stash the verifier (plus a CSRF nonce) in a short-lived httpOnly cookie for
 * the callback. The workspace + user id travel in the signed-ish state param,
 * validated against the cookie nonce on return.
 */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const { searchParams } = new URL(request.url);
    const workspace = await requireWorkspaceForUser(
      getSupabaseServiceClient(), user.id, request, searchParams.get("workspaceId")
    );

    const nonce = crypto.randomBytes(16).toString("hex");
    const { verifier, challenge } = createPkcePair();
    const state = Buffer.from(JSON.stringify({ nonce, workspaceId: workspace.id, userId: user.id })).toString(
      "base64url"
    );

    (await cookies()).set(
      "supabase_oauth",
      Buffer.from(JSON.stringify({ nonce, verifier })).toString("base64url"),
      {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 10 // 10 minutes
      }
    );

    const redirectUri = `${getAppOrigin(request)}/api/auth/supabase/callback`;

    return NextResponse.redirect(buildSupabaseOAuthUrl(state, challenge, redirectUri));
  } catch (error) {
    const origin = new URL(request.url).origin;
    return NextResponse.redirect(`${origin}/dashboard/settings?supabase=error`);
  }
}
