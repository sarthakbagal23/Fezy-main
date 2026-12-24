import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSupabaseServiceClient } from "../../../../lib/supabase";
import { getOrCreateDefaultWorkspace } from "../../../../lib/workspaces";

/**
 * GET /api/auth/callback
 *
 * Supabase redirects here after Google sign-in, email verification,
 * magic-link, and password-recovery clicks.
 * We exchange the PKCE `code` query parameter for a session, persist it
 * in cookies, then redirect the user to a safe in-app route.
 */
/**
 * Only allow same-origin path redirects. Anything else ("//evil.com",
 * "@evil.com", absolute URLs, backslash tricks) falls back to /dashboard/agent.
 */
function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return "/dashboard/agent";
  }
  return raw === "/dashboard" || raw.startsWith("/dashboard?")
    ? raw.replace("/dashboard", "/dashboard/agent")
    : raw;
}

export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  // Google (or Supabase) reports a cancelled / failed OAuth as ?error=…
  if (searchParams.get("error")) {
    console.error(
      "OAuth callback error:",
      searchParams.get("error"),
      searchParams.get("error_description")
    );
    return NextResponse.redirect(`${origin}/login?error=oauth_failed`);
  }

  if (!code) {
    // No code — redirect to login with an error hint
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  const cookieStore = await cookies();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        },
      },
    }
  );

  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    console.error("Auth callback error:", error.message);
    return NextResponse.redirect(`${origin}/login?error=verification_failed`);
  }

  // Google sign-ups never pass through /api/auth/signup, so give them their
  // default workspace here (a no-op for anyone who already has one).
  try {
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      await getOrCreateDefaultWorkspace(getSupabaseServiceClient(), data.user.id, data.user.email);
    }
  } catch (workspaceError) {
    console.error(
      "Failed to ensure default workspace after sign-in:",
      workspaceError instanceof Error ? workspaceError.message : workspaceError
    );
  }

  // Session established — send user to the requested safe route.
  return NextResponse.redirect(`${origin}${next}`);
}
