/**
 * Helpers for working with a stored Google Calendar connection.
 *
 * Google access tokens last an hour, so before one is used — listing
 * calendars, or running a Calendar Scout task — it's refreshed if it's close
 * to expiry and the new token is persisted back to `connections`. Mirrors
 * `supabase-connection.ts`.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptIfEncrypted } from "./crypto";
import { refreshGoogleToken } from "./google-oauth";
import { upsertConnection } from "./workspaces";

/** Refresh when the token has less than this long remaining. */
const REFRESH_THRESHOLD_MS = 5 * 60 * 1000;

export type GoogleCalendarConnectionConfig = {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: string;
  email?: string;
  calendarId?: string;
  calendarName?: string;
  timeZone?: string;
  [key: string]: unknown;
};

function isExpiring(expiresAt?: string): boolean {
  const expiryMs = expiresAt ? new Date(expiresAt).getTime() : Number.NaN;

  // Unknown expiry: assume it needs refreshing. The refresh writes one back.
  if (Number.isNaN(expiryMs)) {
    return true;
  }

  return expiryMs - Date.now() <= REFRESH_THRESHOLD_MS;
}

/**
 * Returns a valid Google access token, refreshing and persisting it first if
 * it's expired or about to expire. The updated config is returned so callers
 * can reuse the refreshed values without re-reading.
 */
export async function ensureFreshGoogleToken(
  supabase: SupabaseClient,
  workspaceId: string,
  config: GoogleCalendarConnectionConfig
): Promise<{ accessToken: string; config: GoogleCalendarConnectionConfig }> {
  // `config` may arrive encrypted (straight from the table) or already
  // decrypted (from a route helper). Tolerate both.
  const accessToken = config.accessToken ? decryptIfEncrypted(config.accessToken) : undefined;
  const refreshToken = config.refreshToken ? decryptIfEncrypted(config.refreshToken) : undefined;

  if (!accessToken && !refreshToken) {
    throw new Error("Google Calendar connection is missing its tokens.");
  }

  if (accessToken && (!refreshToken || !isExpiring(config.expiresAt))) {
    return { accessToken, config };
  }

  if (!refreshToken) {
    throw new Error("Google Calendar token has expired and there is no refresh token.");
  }

  const tokens = await refreshGoogleToken(refreshToken);
  const nextConfig: GoogleCalendarConnectionConfig = {
    ...config,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken ?? refreshToken,
    expiresAt: tokens.expiresAt
  };

  // upsertConnection re-encrypts secret fields on write.
  await upsertConnection(supabase, workspaceId, "google-calendar", nextConfig);

  return { accessToken: tokens.accessToken, config: nextConfig };
}
