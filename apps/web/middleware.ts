import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const AUTH_ROUTES = ["/login", "/signup", "/forgot-password", "/reset-password", "/verify-email"];

export async function middleware(request: NextRequest): Promise<NextResponse> {
  // A nonce CSP requires every page to render dynamically. Muse has static
  // marketing and auth pages, and applying a per-request nonce to those pages
  // prevents Next's hydration scripts from running. Keep the baseline headers
  // in next.config and introduce a report-only CSP after a full nonce rollout.
  let response = NextResponse.next({ request });
  const { pathname } = request.nextUrl;

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    }
  );

  const isDashboard = pathname.startsWith("/dashboard");
  const isDesktop = pathname.startsWith("/desktop");
  const isOnboarding = pathname.startsWith("/onboarding");
  const isAuthRoute = AUTH_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));
  const isPasswordRecovery = pathname === "/reset-password";
  const isLanding = pathname === "/";

  if (isLanding) {
    // Signed-in visitors go straight to their dashboard instead of the
    // marketing page. getSession() is a cookie read — no network round-trip on
    // the highest-traffic route.
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      return NextResponse.redirect(new URL("/dashboard/agent", request.url));
    }
    return response;
  }

  if (isDashboard || isDesktop || isOnboarding) {
    // Protected routes: use getUser() — validates JWT with Supabase server.
    // This is the secure path; the extra network call is acceptable here.
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      // Preserve the target so we return here after login (e.g. desktop pairing).
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return response;
  }

  if (isAuthRoute) {
    // A password-recovery link intentionally creates a short-lived Supabase
    // session. Do not bounce that session to the dashboard before it can set
    // a new password.
    if (isPasswordRecovery) {
      return response;
    }

    // Auth routes (login, signup, etc.): use getSession() — reads the JWT
    // from the cookie without a network round-trip. Fast. We only need to
    // know if a session exists to redirect already-signed-in users away.
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      return NextResponse.redirect(new URL("/dashboard/agent", request.url));
    }
    return response;
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico).*)"
  ],
};
