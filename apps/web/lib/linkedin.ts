/**
 * Server-side LinkedIn helpers ("Share on LinkedIn" — scope w_member_social).
 *
 * Runs only on the server; tokens never reach the browser. Self-serve LinkedIn
 * apps get a ~60 day access token and NO refresh token, so an expired
 * connection means "connect again", not a silent refresh.
 *
 * Nothing in this file decides whether to post. Callers must have an explicit
 * user approval first (see lib/post-request.ts).
 */

const AUTH_URL = "https://www.linkedin.com/oauth/v2/authorization";
const TOKEN_URL = "https://www.linkedin.com/oauth/v2/accessToken";
const USERINFO_URL = "https://api.linkedin.com/v2/userinfo";
const REST_URL = "https://api.linkedin.com/rest";

/** LinkedIn dates API versions as YYYYMM and retires old ones; override via env. */
const DEFAULT_API_VERSION = "202606";

export const LINKEDIN_MAX_TEXT = 3000;
export const LINKEDIN_MAX_IMAGES = 20;

const OAUTH_SCOPES = "openid profile w_member_social";

export type LinkedInOAuthState = { nonce: string; workspaceId: string; userId: string };

export type LinkedInTokens = { accessToken: string; expiresAt: string };

export type LinkedInConnectionConfig = {
  accessToken?: string;
  expiresAt?: string;
  memberId?: string;
  name?: string | null;
  [key: string]: unknown;
};

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export function isLinkedInConfigured(): boolean {
  return Boolean(process.env.LINKEDIN_CLIENT_ID && process.env.LINKEDIN_CLIENT_SECRET);
}

export function buildLinkedInOAuthUrl(state: string, redirectUri: string): string {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: requireEnv("LINKEDIN_CLIENT_ID"),
    redirect_uri: redirectUri,
    scope: OAUTH_SCOPES,
    state
  });
  return `${AUTH_URL}?${params.toString()}`;
}

export function parseLinkedInOAuthState(raw: string): LinkedInOAuthState {
  const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Partial<LinkedInOAuthState>;
  if (!parsed.nonce || !parsed.userId || !parsed.workspaceId) throw new Error("Invalid OAuth state");
  return { nonce: parsed.nonce, userId: parsed.userId, workspaceId: parsed.workspaceId };
}

export async function exchangeLinkedInCode(code: string, redirectUri: string): Promise<LinkedInTokens> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: requireEnv("LINKEDIN_CLIENT_ID"),
      client_secret: requireEnv("LINKEDIN_CLIENT_SECRET")
    })
  });
  if (!res.ok) throw new Error(`LinkedIn token exchange failed (${res.status})`);
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error("LinkedIn returned no access token.");
  const seconds = typeof data.expires_in === "number" ? data.expires_in : 60 * 24 * 3600;
  return { accessToken: data.access_token, expiresAt: new Date(Date.now() + seconds * 1000).toISOString() };
}

/** `sub` is the member id used to build the author URN. */
export async function getLinkedInProfile(accessToken: string): Promise<{ memberId: string; name: string | null }> {
  const res = await fetch(USERINFO_URL, { headers: { authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new Error(`LinkedIn profile lookup failed (${res.status})`);
  const data = (await res.json()) as { sub?: string; name?: string };
  if (!data.sub) throw new Error("LinkedIn returned no member id.");
  return { memberId: data.sub, name: data.name ?? null };
}

export function isLinkedInTokenExpired(config: LinkedInConnectionConfig, now = Date.now()): boolean {
  const at = config.expiresAt ? new Date(config.expiresAt).getTime() : Number.NaN;
  return Number.isNaN(at) ? false : at - now <= 60_000;
}

/**
 * Post text uses LinkedIn's "little text" markup, where these characters
 * mean something. `#` is left alone so hashtags still work.
 */
export function escapeLinkedInText(text: string): string {
  return text.replace(/[\\|{}@[\]()<>*_~]/g, (c) => `\\${c}`);
}

export type LinkedInPostInput = {
  authorUrn: string;
  text: string;
  /** Uploaded image URNs, in slide order. */
  imageUrns: string[];
  altText?: string;
};

/** Pure: the JSON body for POST /rest/posts. Exported for tests. */
export function buildLinkedInPostBody(input: LinkedInPostInput): Record<string, unknown> {
  const body: Record<string, unknown> = {
    author: input.authorUrn,
    commentary: escapeLinkedInText(input.text),
    visibility: "PUBLIC",
    distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
    lifecycleState: "PUBLISHED",
    isReshareDisabledByAuthor: false
  };
  const alt = (input.altText ?? "").slice(0, 4000);

  if (input.imageUrns.length === 1) {
    body.content = { media: { id: input.imageUrns[0], altText: alt } };
  } else if (input.imageUrns.length > 1) {
    body.content = {
      multiImage: { images: input.imageUrns.map((id, i) => ({ id, altText: alt ? `${alt} (${i + 1})` : "" })) }
    };
  }
  return body;
}

function restHeaders(accessToken: string): Record<string, string> {
  return {
    authorization: `Bearer ${accessToken}`,
    "linkedin-version": process.env.LINKEDIN_API_VERSION || DEFAULT_API_VERSION,
    "x-restli-protocol-version": "2.0.0"
  };
}

async function uploadImage(accessToken: string, authorUrn: string, png: Uint8Array): Promise<string> {
  const init = await fetch(`${REST_URL}/images?action=initializeUpload`, {
    method: "POST",
    headers: { ...restHeaders(accessToken), "content-type": "application/json" },
    body: JSON.stringify({ initializeUploadRequest: { owner: authorUrn } })
  });
  if (!init.ok) throw new Error(`LinkedIn image upload could not start (${init.status})`);
  const { value } = (await init.json()) as { value?: { uploadUrl?: string; image?: string } };
  if (!value?.uploadUrl || !value.image) throw new Error("LinkedIn gave no upload address.");

  const put = await fetch(value.uploadUrl, {
    method: "PUT",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/octet-stream" },
    body: png as unknown as BodyInit
  });
  if (!put.ok) throw new Error(`LinkedIn image upload failed (${put.status})`);
  return value.image;
}

export type PublishResult = { postUrn: string | null; postUrl: string | null };

/** Uploads the images, then creates the post. Throws with a user-safe message. */
export async function publishToLinkedIn(params: {
  accessToken: string;
  memberId: string;
  text: string;
  images: Uint8Array[];
  altText?: string;
}): Promise<PublishResult> {
  const authorUrn = `urn:li:person:${params.memberId}`;
  const imageUrns: string[] = [];
  for (const png of params.images.slice(0, LINKEDIN_MAX_IMAGES)) {
    imageUrns.push(await uploadImage(params.accessToken, authorUrn, png));
  }

  const res = await fetch(`${REST_URL}/posts`, {
    method: "POST",
    headers: { ...restHeaders(params.accessToken), "content-type": "application/json" },
    body: JSON.stringify(
      buildLinkedInPostBody({ authorUrn, text: params.text, imageUrns, altText: params.altText })
    )
  });

  if (res.status === 401) throw new Error("LinkedIn says the connection expired. Connect LinkedIn again in Settings.");
  if (!res.ok) throw new Error(`LinkedIn refused the post (${res.status}).`);

  const postUrn = res.headers.get("x-restli-id");
  return { postUrn, postUrl: postUrn ? `https://www.linkedin.com/feed/update/${postUrn}/` : null };
}
