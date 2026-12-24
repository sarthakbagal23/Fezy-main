import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireAuth } from "../../../../lib/auth";
import { buildVercelInstallUrl } from "../../../../lib/vercel-oauth";
import { getSupabaseServiceClient } from "../../../../lib/supabase";
import { requireWorkspaceForUser } from "../../../../lib/workspaces";

/**
 * GET /api/auth/vercel
 *
 * Initiates the Vercel integration install flow. The workspace + user id travel
 * in the `state` param (echoed back by Vercel), validated against a CSRF nonce
 * stored in a short-lived httpOnly cookie.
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

    (await cookies()).set("vercel_oauth_nonce", nonce, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 10 // 10 minutes
    });

    return NextResponse.redirect(buildVercelInstallUrl(state));
  } catch (error) {
    const origin = new URL(request.url).origin;
    return NextResponse.redirect(`${origin}/dashboard/settings?vercel=error`);
  }
}
