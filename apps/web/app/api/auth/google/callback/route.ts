import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  exchangeGoogleCode,
  getGoogleAccountEmail,
  listGoogleCalendars,
  parseGoogleOAuthState,
  type GoogleOAuthState
} from "../../../../../lib/google-oauth";
import { getAppOrigin } from "../../../../../lib/oauth-origin";
import { connectionReturnPath } from "../../../../../lib/onboarding";
import { getSupabaseServiceClient } from "../../../../../lib/supabase";
import { getWorkspaceOrDefaultForUser, upsertConnection } from "../../../../../lib/workspaces";

/**
 * GET /api/auth/google/callback
 *
 * Google redirects the user here after they grant calendar access. We verify
 * the CSRF nonce, exchange the code for tokens, and store them server-side.
 * The primary calendar is selected immediately so the skill works without a
 * second step; the picker in Settings lets them change it.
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
    return NextResponse.redirect(settingsUrl("google=denied"));
  }

  if (!code || !rawState) {
    return NextResponse.redirect(settingsUrl("google=error"));
  }

  let state: GoogleOAuthState;

  try {
    state = parseGoogleOAuthState(rawState);
  } catch {
    return NextResponse.redirect(settingsUrl("google=error"));
  }

  const cookieStore = await cookies();
  const storedNonce = cookieStore.get("google_oauth_nonce")?.value;
  cookieStore.delete("google_oauth_nonce");

  if (!storedNonce || storedNonce !== state.nonce) {
    return NextResponse.redirect(settingsUrl("google=error"));
  }

  try {
    const redirectUri = `${getAppOrigin(request)}/api/auth/google/callback`;
    const tokens = await exchangeGoogleCode(code, redirectUri);

    const supabase = getSupabaseServiceClient();
    const workspace = await getWorkspaceOrDefaultForUser(
      supabase, state.workspaceId, state.userId
    );

    // Both are display/default metadata — a failure here must not lose the
    // tokens we just obtained.
    const [email, calendars] = await Promise.all([
      getGoogleAccountEmail(tokens.accessToken).catch(() => null),
      listGoogleCalendars(tokens.accessToken).catch(() => [])
    ]);
    const primary = calendars.find((c) => c.primary) ?? calendars[0];

    await upsertConnection(supabase, workspace.id, "google-calendar", {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: tokens.expiresAt,
      email,
      calendarId: primary?.id ?? "primary",
      calendarName: primary?.name ?? "Primary",
      timeZone: primary?.timeZone ?? null
    });

    // Mid-onboarding, return to the flow rather than Settings.
    const base = await connectionReturnPath(supabase, state.userId);
    const target = new URL(base, request.url);
    target.searchParams.set("google", "connected");
    target.searchParams.set("workspaceId", workspace.id);

    return NextResponse.redirect(target);
  } catch (error) {
    console.error("Google OAuth callback error:", error);
    return NextResponse.redirect(settingsUrl("google=error"));
  }
}
