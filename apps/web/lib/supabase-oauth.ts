/**
 * Server-side Supabase OAuth2 helpers (Management API).
 *
 * All functions run exclusively on the server. Access / refresh tokens and
 * service role keys are never exposed to the browser.
 *
 * Flow mirrors the GitHub OAuth helper (`github-oauth.ts`) but uses PKCE, which
 * the Supabase OAuth server requires. After authorization the access token
 * grants full Management API access on behalf of the user, which lets us:
 *   - list their projects       (GET /v1/projects)
 *   - reveal a project's keys    (GET /v1/projects/{ref}/api-keys?reveal=true)
 * so the user never has to paste a URL or service role key by hand.
 *
 * Supabase access tokens are short-lived (~1 day) and come with a refresh
 * token, so we also expose `refreshAccessToken`.
 */

import crypto from "node:crypto";

const SUPABASE_OAUTH_AUTHORIZE_URL = "https://api.supabase.com/v1/oauth/authorize";
const SUPABASE_OAUTH_TOKEN_URL = "https://api.supabase.com/v1/oauth/token";
const SUPABASE_API_URL = "https://api.supabase.com";

export type SupabaseOAuthState = {
  nonce: string;
  workspaceId: string;
  userId: string;
};

export type SupabaseTokenSet = {
  accessToken: string;
  refreshToken: string;
  /** Absolute expiry as an ISO timestamp. */
  expiresAt: string;
};

export type SupabaseProject = {
  id: string; // project ref
  name: string;
  region: string;
  organization_id: string;
};

function requireEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

/** Basic auth header for the token endpoint (client_id:client_secret). */
function clientAuthHeader(): string {
  const clientId = requireEnv("SUPABASE_OAUTH_CLIENT_ID");
  const clientSecret = requireEnv("SUPABASE_OAUTH_CLIENT_SECRET");

  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
}

// ── PKCE ─────────────────────────────────────────────────────────────────────

/** Generates a PKCE code verifier + its S256 challenge. */
export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = crypto.randomBytes(48).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");

  return { verifier, challenge };
}

/**
 * Builds the Supabase authorization URL the user is redirected to.
 * `redirectUri` must exactly match one registered on the OAuth app.
 */
export function buildSupabaseOAuthUrl(
  state: string,
  codeChallenge: string,
  redirectUri: string
): string {
  const clientId = requireEnv("SUPABASE_OAUTH_CLIENT_ID");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256"
  });

  return `${SUPABASE_OAUTH_AUTHORIZE_URL}?${params.toString()}`;
}

/** Parses and decodes the base64url-encoded OAuth state parameter. */
export function parseSupabaseOAuthState(raw: string): SupabaseOAuthState {
  const decoded = Buffer.from(raw, "base64url").toString("utf8");
  const parsed = JSON.parse(decoded) as Partial<SupabaseOAuthState>;

  if (!parsed.nonce || !parsed.userId) {
    throw new Error("Invalid OAuth state");
  }

  return {
    nonce: parsed.nonce,
    workspaceId: parsed.workspaceId ?? "",
    userId: parsed.userId
  };
}

// ── Token exchange / refresh ─────────────────────────────────────────────────

function toTokenSet(data: {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
}): SupabaseTokenSet {
  if (!data.access_token || !data.refresh_token) {
    throw new Error("Supabase token response missing tokens.");
  }

  // Refresh a minute early to avoid dispatching with a token about to expire.
  const expiresInMs = (data.expires_in ?? 86400) * 1000;
  const expiresAt = new Date(Date.now() + expiresInMs).toISOString();

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt
  };
}

/** Exchanges an authorization code (+ PKCE verifier) for a token set. */
export async function exchangeSupabaseCode(
  code: string,
  codeVerifier: string,
  redirectUri: string
): Promise<SupabaseTokenSet> {
  const response = await fetch(SUPABASE_OAUTH_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: clientAuthHeader(),
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json"
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier
    }).toString()
  });

  if (!response.ok) {
    throw new Error(`Supabase token exchange failed: ${response.statusText}`);
  }

  return toTokenSet(await response.json());
}

/** Exchanges a refresh token for a fresh token set. */
export async function refreshSupabaseToken(refreshToken: string): Promise<SupabaseTokenSet> {
  const response = await fetch(SUPABASE_OAUTH_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: clientAuthHeader(),
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json"
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken
    }).toString()
  });

  if (!response.ok) {
    throw new Error(`Supabase token refresh failed: ${response.statusText}`);
  }

  return toTokenSet(await response.json());
}

// ── Management API ───────────────────────────────────────────────────────────

/** Lists the projects the authorized user can access. */
export async function listSupabaseProjects(accessToken: string): Promise<SupabaseProject[]> {
  const response = await fetch(`${SUPABASE_API_URL}/v1/projects`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json"
    }
  });

  if (!response.ok) {
    throw new Error(`Failed to list Supabase projects: ${response.statusText}`);
  }

  const data = (await response.json()) as SupabaseProject[];

  return data.map((project) => ({
    id: project.id,
    name: project.name,
    region: project.region,
    organization_id: project.organization_id
  }));
}

/**
 * Retrieves a project's `service_role` API key via the Management API.
 * Requires `reveal=true` to return the secret value.
 */
export class ServiceRoleKeyError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ServiceRoleKeyError";
    this.status = status;
  }
}

export async function getServiceRoleKey(accessToken: string, projectRef: string): Promise<string> {
  const response = await fetch(
    `${SUPABASE_API_URL}/v1/projects/${projectRef}/api-keys?reveal=true`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json"
      }
    }
  );

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    let detail = "";
    try {
      const parsed = JSON.parse(body) as { message?: string };
      detail = parsed.message ?? "";
    } catch {
      detail = body.slice(0, 160);
    }

    // Revealing a secret key requires Owner/Administrator rights on the
    // organization that owns the project. Members with a lower role can list
    // the project but not read its keys, which surfaces as a bare 403.
    if (response.status === 403 || response.status === 401) {
      throw new ServiceRoleKeyError(
        "Fezy couldn't read this project's API keys. Revealing them requires " +
          "Owner or Administrator access to the Supabase organization that owns " +
          "the project. Ask an owner to connect it, or paste the service role " +
          "key manually below." + (detail ? ` (Supabase said: ${detail})` : ""),
        response.status
      );
    }

    throw new ServiceRoleKeyError(
      `Failed to read Supabase API keys: ${detail || response.statusText}`,
      response.status
    );
  }

  const keys = (await response.json()) as Array<{
    name?: string;
    api_key?: string;
    type?: string;
  }>;

  // Legacy projects expose `service_role`; newer ones issue `sb_secret_…`
  // keys, which are typed rather than named.
  const serviceRole =
    keys.find((key) => key.name === "service_role") ??
    keys.find((key) => key.type === "secret") ??
    keys.find((key) => typeof key.api_key === "string" && key.api_key.startsWith("sb_secret_"));

  if (!serviceRole?.api_key) {
    throw new ServiceRoleKeyError(
      "This project has no readable service role key. Paste it manually below.",
      response.status
    );
  }

  return serviceRole.api_key;
}

/** Convenience: derives the REST/project URL from a project ref. */
export function projectUrlFromRef(projectRef: string): string {
  return `https://${projectRef}.supabase.co`;
}
