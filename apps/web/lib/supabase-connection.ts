/**
 * Helpers for working with a stored Supabase OAuth connection.
 *
 * Supabase access tokens expire (~1 day), so before we use one — whether to
 * list projects, reveal keys, or inject it into a dispatched task — we refresh
 * it if it's close to expiry and persist the new token set back to the
 * `connections` table.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptIfEncrypted } from "./crypto";
import { refreshSupabaseToken } from "./supabase-oauth";
import { upsertConnection } from "./workspaces";

/** Refresh when the token has less than this long remaining. */
const REFRESH_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes

export type SupabaseConnectionConfig = {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: string;
  projectRef?: string;
  url?: string;
  serviceRoleKey?: string;
  projectName?: string;
  [key: string]: unknown;
};

function isExpiring(expiresAt?: string): boolean {
  const expiryMs = expiresAt ? new Date(expiresAt).getTime() : Number.NaN;

  // Unknown or unparseable expiry — assume it needs refreshing. Connections
  // stored before expiry was tracked would otherwise keep sending a long-dead
  // token, which the Management API answers with a bare "Unauthorized".
  // Refreshing writes an expiresAt back, so this self-corrects after one call.
  if (Number.isNaN(expiryMs)) {
    return true;
  }

  return expiryMs - Date.now() <= REFRESH_THRESHOLD_MS;
}

/**
 * Returns a valid Supabase access token for the connection, refreshing and
 * persisting it first if it's expired or about to expire. The updated config is
 * returned so callers can reuse the refreshed values without re-reading.
 */
export async function ensureFreshSupabaseToken(
  supabase: SupabaseClient,
  workspaceId: string,
  config: SupabaseConnectionConfig
): Promise<{ accessToken: string; config: SupabaseConnectionConfig }> {
  // `config` may arrive encrypted (straight from the connections table) or
  // already decrypted (from a provider route helper). Tolerate both.
  const accessToken = config.accessToken ? decryptIfEncrypted(config.accessToken) : undefined;

  if (!accessToken) {
    throw new Error("Supabase connection is missing an access token.");
  }

  const refreshToken = config.refreshToken ? decryptIfEncrypted(config.refreshToken) : undefined;

  if (!refreshToken || !isExpiring(config.expiresAt)) {
    return { accessToken, config };
  }

  const tokens = await refreshSupabaseToken(refreshToken);
  const nextConfig: SupabaseConnectionConfig = {
    ...config,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresAt: tokens.expiresAt
  };

  // upsertConnection re-encrypts secret fields on write.
  await upsertConnection(supabase, workspaceId, "supabase", nextConfig);

  return { accessToken: tokens.accessToken, config: nextConfig };
}
