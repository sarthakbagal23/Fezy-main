import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { createBrowserClient as ssrCreateBrowserClient } from "@supabase/ssr";

let serviceClient: SupabaseClient | null = null;

/**
 * Browser / client-component Supabase client.
 * NEXT_PUBLIC_* vars are always available in the browser bundle.
 */
export function createBrowserClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set in .env.local"
    );
  }

  return ssrCreateBrowserClient(url, key);
}

/**
 * Server-side Supabase client (anon key, no session persistence).
 */
export function createServerClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set in .env.local"
    );
  }

  return createSupabaseClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

/**
 * Service-role Supabase client — bypasses RLS.
 * Server-only. Never expose to the browser.
 */
export function getSupabaseServiceClient(): SupabaseClient {
  if (serviceClient) return serviceClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local"
    );
  }

  serviceClient = createSupabaseClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  return serviceClient;
}
