/**
 * Server-side GitHub OAuth helpers.
 *
 * All functions in this module run exclusively on the server. Access tokens
 * are never exposed to the browser.
 */

const GITHUB_OAUTH_URL = "https://github.com/login/oauth/authorize";
const GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token";
const GITHUB_API_URL = "https://api.github.com";

// Scopes needed: repo access (for private repos) + read:user for display
const OAUTH_SCOPES = "repo read:user";

export type GitHubOAuthState = {
  nonce: string;
  workspaceId: string;
  userId: string;
};

export type GitHubRepo = {
  id: number;
  full_name: string;
  name: string;
  owner: { login: string };
  private: boolean;
  description: string | null;
  updated_at: string;
};

export type GitHubUser = {
  login: string;
  avatar_url: string;
  name: string | null;
};

function requireEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

/**
 * Builds the GitHub authorization URL the user is redirected to.
 */
export function buildGitHubOAuthUrl(state: string): string {
  const clientId = requireEnv("GITHUB_CLIENT_ID");
  const params = new URLSearchParams({
    client_id: clientId,
    scope: OAUTH_SCOPES,
    state,
    allow_signup: "false"
  });

  return `${GITHUB_OAUTH_URL}?${params.toString()}`;
}

/**
 * Parses and decodes the base64url-encoded OAuth state parameter.
 */
export function parseOAuthState(raw: string): GitHubOAuthState {
  const decoded = Buffer.from(raw, "base64url").toString("utf8");
  const parsed = JSON.parse(decoded) as Partial<GitHubOAuthState>;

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
 * Exchanges a GitHub OAuth code for an access token.
 * This is a server-to-server call — the token never touches the browser.
 */
export async function exchangeCodeForToken(code: string): Promise<string> {
  const clientId = requireEnv("GITHUB_CLIENT_ID");
  const clientSecret = requireEnv("GITHUB_CLIENT_SECRET");

  const response = await fetch(GITHUB_TOKEN_URL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code
    })
  });

  if (!response.ok) {
    throw new Error(`GitHub token exchange failed: ${response.statusText}`);
  }

  const data = (await response.json()) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };

  if (data.error || !data.access_token) {
    throw new Error(data.error_description ?? data.error ?? "GitHub token exchange failed.");
  }

  return data.access_token;
}

/**
 * Fetches the authenticated GitHub user's profile.
 */
export async function getGitHubUser(accessToken: string): Promise<GitHubUser> {
  const response = await fetch(`${GITHUB_API_URL}/user`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    }
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch GitHub user: ${response.statusText}`);
  }

  return response.json() as Promise<GitHubUser>;
}

/**
 * Lists all repositories accessible to the given token.
 * Fetches up to 3 pages (300 repos) to keep things reasonable.
 */
export async function listUserRepos(accessToken: string): Promise<GitHubRepo[]> {
  const repos: GitHubRepo[] = [];
  const perPage = 100;
  const maxPages = 3;

  for (let page = 1; page <= maxPages; page++) {
    const params = new URLSearchParams({
      visibility: "all",
      affiliation: "owner,collaborator,organization_member",
      sort: "updated",
      direction: "desc",
      per_page: String(perPage),
      page: String(page)
    });

    const response = await fetch(`${GITHUB_API_URL}/user/repos?${params.toString()}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28"
      }
    });

    if (!response.ok) {
      throw new Error(`Failed to list GitHub repositories: ${response.statusText}`);
    }

    const page_data = (await response.json()) as GitHubRepo[];
    repos.push(...page_data);

    if (page_data.length < perPage) {
      break;
    }
  }

  return repos;
}
