/**
 * Server-side Vercel OAuth helpers (connectable-account integration).
 *
 * All functions run exclusively on the server. The access token is never
 * exposed to the browser. Flow mirrors the GitHub helper: the user installs the
 * integration, Vercel redirects back with a `code` (and `team_id` /
 * `configuration_id`), we exchange it for a long-lived access token, then list
 * the user's projects so they can pick the one this workspace deploys.
 */

const VERCEL_TOKEN_URL = "https://api.vercel.com/v2/oauth/access_token";
const VERCEL_API_URL = "https://api.vercel.com";

export type VercelOAuthState = {
  nonce: string;
  workspaceId: string;
  userId: string;
};

export type VercelTokenResult = {
  accessToken: string;
  teamId: string | null;
  installationId: string | null;
};

export type VercelProject = {
  id: string;
  name: string;
};

function requireEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

/**
 * Builds the Vercel integration install URL. The user is sent here to install
 * the integration and pick which Vercel account/team to connect.
 */
export function buildVercelInstallUrl(state: string): string {
  const slug = requireEnv("VERCEL_INTEGRATION_SLUG");
  const params = new URLSearchParams({ state });

  return `https://vercel.com/integrations/${slug}/new?${params.toString()}`;
}

/** Parses and decodes the base64url-encoded OAuth state parameter. */
export function parseVercelOAuthState(raw: string): VercelOAuthState {
  const decoded = Buffer.from(raw, "base64url").toString("utf8");
  const parsed = JSON.parse(decoded) as Partial<VercelOAuthState>;

  if (!parsed.nonce || !parsed.userId) {
    throw new Error("Invalid OAuth state");
  }

  return {
    nonce: parsed.nonce,
    workspaceId: parsed.workspaceId ?? "",
    userId: parsed.userId
  };
}

/**
 * Exchanges an authorization code for a Vercel access token.
 * Server-to-server — the token never touches the browser.
 */
export async function exchangeVercelCode(
  code: string,
  redirectUri: string
): Promise<VercelTokenResult> {
  const clientId = requireEnv("VERCEL_CLIENT_ID");
  const clientSecret = requireEnv("VERCEL_CLIENT_SECRET");

  const response = await fetch(VERCEL_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json"
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri
    }).toString()
  });

  if (!response.ok) {
    throw new Error(`Vercel token exchange failed: ${response.statusText}`);
  }

  const data = (await response.json()) as {
    access_token?: string;
    team_id?: string | null;
    installation_id?: string | null;
  };

  if (!data.access_token) {
    throw new Error("Vercel token response missing access_token.");
  }

  return {
    accessToken: data.access_token,
    teamId: data.team_id ?? null,
    installationId: data.installation_id ?? null
  };
}

/** Lists the projects accessible by the token (scoped to a team if provided). */
export async function listVercelProjects(
  accessToken: string,
  teamId: string | null
): Promise<VercelProject[]> {
  const params = new URLSearchParams({ limit: "100" });

  if (teamId) {
    params.set("teamId", teamId);
  }

  const response = await fetch(`${VERCEL_API_URL}/v9/projects?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json"
    }
  });

  if (!response.ok) {
    throw new Error(`Failed to list Vercel projects: ${response.statusText}`);
  }

  const data = (await response.json()) as { projects?: Array<{ id: string; name: string }> };

  return (data.projects ?? []).map((project) => ({ id: project.id, name: project.name }));
}
