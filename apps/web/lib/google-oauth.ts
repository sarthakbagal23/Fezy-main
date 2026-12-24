/**
 * Server-side Google OAuth helpers (Calendar Scout).
 *
 * All functions run exclusively on the server. Tokens never reach the browser.
 * Flow mirrors the other providers: the user authorises, Google redirects back
 * with a `code`, we exchange it for an access + refresh token pair, then read
 * the calendar list so they can pick which calendar Muse reads.
 *
 * Access tokens last an hour; the refresh token is what makes the connection
 * durable. `access_type=offline` + `prompt=consent` are both required or
 * Google only issues a refresh token on the very first authorisation.
 */

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo";
const CALENDAR_API_URL = "https://www.googleapis.com/calendar/v3";

// Read-only calendar access, plus the account email for display.
const OAUTH_SCOPES = [
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/userinfo.email"
].join(" ");

export type GoogleOAuthState = {
  nonce: string;
  workspaceId: string;
  userId: string;
};

export type GoogleTokenSet = {
  accessToken: string;
  refreshToken: string | null;
  /** ISO timestamp of when `accessToken` stops working. */
  expiresAt: string;
};

export type GoogleCalendarSummary = {
  id: string;
  name: string;
  timeZone: string | null;
  primary: boolean;
};

function requireEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

/** Builds the Google consent URL the user is redirected to. */
export function buildGoogleOAuthUrl(state: string, redirectUri: string): string {
  const params = new URLSearchParams({
    client_id: requireEnv("GOOGLE_CLIENT_ID"),
    redirect_uri: redirectUri,
    response_type: "code",
    scope: OAUTH_SCOPES,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state
  });

  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

/** Parses and decodes the base64url-encoded OAuth state parameter. */
export function parseGoogleOAuthState(raw: string): GoogleOAuthState {
  const decoded = Buffer.from(raw, "base64url").toString("utf8");
  const parsed = JSON.parse(decoded) as Partial<GoogleOAuthState>;

  if (!parsed.nonce || !parsed.userId) {
    throw new Error("Invalid OAuth state");
  }

  return {
    nonce: parsed.nonce,
    workspaceId: parsed.workspaceId ?? "",
    userId: parsed.userId
  };
}

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
};

function toTokenSet(data: TokenResponse, fallbackRefreshToken: string | null): GoogleTokenSet {
  if (!data.access_token) {
    throw new Error(
      data.error_description ?? data.error ?? "Google token response missing access_token."
    );
  }

  // A refresh only returns the access token; keep the refresh token we have.
  const expiresIn = typeof data.expires_in === "number" ? data.expires_in : 3600;

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? fallbackRefreshToken,
    expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString()
  };
}

/** Exchanges an authorization code for tokens. Server-to-server only. */
export async function exchangeGoogleCode(
  code: string,
  redirectUri: string
): Promise<GoogleTokenSet> {
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      client_id: requireEnv("GOOGLE_CLIENT_ID"),
      client_secret: requireEnv("GOOGLE_CLIENT_SECRET"),
      code,
      redirect_uri: redirectUri,
      grant_type: "authorization_code"
    }).toString()
  });

  const data = (await response.json().catch(() => ({}))) as TokenResponse;

  if (!response.ok) {
    throw new Error(
      `Google token exchange failed: ${data.error_description ?? data.error ?? response.statusText}`
    );
  }

  return toTokenSet(data, null);
}

/** Exchanges a refresh token for a fresh access token. */
export async function refreshGoogleToken(refreshToken: string): Promise<GoogleTokenSet> {
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      client_id: requireEnv("GOOGLE_CLIENT_ID"),
      client_secret: requireEnv("GOOGLE_CLIENT_SECRET"),
      refresh_token: refreshToken,
      grant_type: "refresh_token"
    }).toString()
  });

  const data = (await response.json().catch(() => ({}))) as TokenResponse;

  if (!response.ok) {
    // `invalid_grant` means the user revoked access in their Google account —
    // the connection is dead and only reconnecting fixes it.
    throw new Error(
      `Google token refresh failed: ${data.error_description ?? data.error ?? response.statusText}`
    );
  }

  return toTokenSet(data, refreshToken);
}

/** The connected account's email, for display in Settings. */
export async function getGoogleAccountEmail(accessToken: string): Promise<string | null> {
  const response = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" }
  });

  if (!response.ok) {
    return null;
  }

  const data = (await response.json()) as { email?: string };
  return data.email ?? null;
}

/** Calendars the token can read, primary first. */
export async function listGoogleCalendars(accessToken: string): Promise<GoogleCalendarSummary[]> {
  const params = new URLSearchParams({ minAccessRole: "reader", maxResults: "100" });
  const response = await fetch(`${CALENDAR_API_URL}/users/me/calendarList?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" }
  });

  if (!response.ok) {
    throw new Error(`Failed to list Google calendars: ${response.statusText}`);
  }

  const data = (await response.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      summaryOverride?: string;
      timeZone?: string;
      primary?: boolean;
    }>;
  };

  return (data.items ?? [])
    .map((item) => ({
      id: item.id,
      name: item.summaryOverride ?? item.summary ?? item.id,
      timeZone: item.timeZone ?? null,
      primary: Boolean(item.primary)
    }))
    .sort((a, b) => Number(b.primary) - Number(a.primary));
}
