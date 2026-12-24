import type { User } from "@supabase/supabase-js";
import { createServerClient as ssrCreateServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseServiceClient } from "./supabase";

type AuthContext = {
  user: User;
  token: string | null;
};

function unauthorized(): Response {
  return new Response(JSON.stringify({ error: "Unauthorized" }), {
    status: 401,
    headers: { "content-type": "application/json" }
  });
}

function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set.");
  }
  return { url, key };
}

/**
 * Read-only session client — safe in Server Components and layouts.
 * The no-op setAll() prevents any cookie writes, which would crash
 * outside a Route Handler / Server Action.
 */
async function createReadOnlySessionClient() {
  const { url, key } = supabaseEnv();
  const cookieStore = await cookies();

  return ssrCreateServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll() {
        // Intentional no-op — never write cookies from Server Components.
      }
    }
  });
}

/**
 * Writable session client — Route Handlers only.
 * Writes refreshed tokens back to cookies so the browser session stays alive.
 */
async function createWritableSessionClient() {
  const { url, key } = supabaseEnv();
  const cookieStore = await cookies();

  return ssrCreateServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Silently swallow if somehow called outside a Route Handler.
        }
      }
    }
  });
}

/**
 * Returns the current user from the session cookie.
 * Safe to call from Server Components and layouts.
 */
export async function getCurrentUser(): Promise<User | null> {
  try {
    const supabase = await createReadOnlySessionClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    return data.user;
  } catch {
    return null;
  }
}

/**
 * Verifies auth for Route Handlers. Accepts:
 *   1. A session cookie (browser)
 *   2. Authorization: Bearer <token> (agent / API clients)
 */
export async function requireAuth(request: Request): Promise<AuthContext> {
  // Cookie-based session — use getUser() to verify the JWT with Supabase Auth server
  const supabase = await createWritableSessionClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (!userError && userData.user) {
    // We need the access token too — read the session only to extract the token,
    // but the user object came from the verified getUser() call above.
    const { data: sessionData } = await supabase.auth.getSession();
    return {
      user: userData.user,
      token: sessionData.session?.access_token ?? null
    };
  }

  // Bearer token fallback
  const authHeader = request.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) throw unauthorized();

  const serviceClient = getSupabaseServiceClient();
  const { data, error } = await serviceClient.auth.getUser(token);

  if (error || !data.user) throw unauthorized();

  return { user: data.user, token };
}
