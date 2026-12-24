import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptIfEncrypted, ensureEncrypted } from "./crypto";

const GROQ_MODELS_URL = "https://api.groq.com/openai/v1/models";
const FISH_KEY_URL = "https://api.fish.audio/apikey/self";
const MIN_API_KEY_LENGTH = 20;
const MAX_API_KEY_LENGTH = 512;

export const AGENT_CREDENTIAL_PROVIDERS = ["groq", "fish"] as const;
export type AgentCredentialProvider = (typeof AGENT_CREDENTIAL_PROVIDERS)[number];

type ProviderConfig = {
  /** Product name shown in Settings and in error messages. */
  label: string;
  /** A cheap authenticated endpoint that confirms the key is valid. */
  verifyUrl: string;
};

const PROVIDERS: Record<AgentCredentialProvider, ProviderConfig> = {
  groq: { label: "Groq", verifyUrl: GROQ_MODELS_URL },
  fish: { label: "Fish Audio", verifyUrl: FISH_KEY_URL }
};

type AgentCredentialRow = {
  user_id: string;
  provider: AgentCredentialProvider;
  encrypted_api_key: string;
  key_hint: string;
  created_at: string;
  updated_at: string;
};

export type AgentCredentialStatus = {
  configured: boolean;
  provider: AgentCredentialProvider | null;
  updatedAt: string | null;
  maskedKey: string | null;
};

export type AgentCredentialStatuses = Record<AgentCredentialProvider, AgentCredentialStatus>;

export function isAgentCredentialProvider(value: unknown): value is AgentCredentialProvider {
  return (
    typeof value === "string" &&
    (AGENT_CREDENTIAL_PROVIDERS as readonly string[]).includes(value)
  );
}

export function emptyAgentCredentialStatus(): AgentCredentialStatus {
  return { configured: false, provider: null, updatedAt: null, maskedKey: null };
}

export function emptyAgentCredentialStatuses(): AgentCredentialStatuses {
  return {
    groq: emptyAgentCredentialStatus(),
    fish: emptyAgentCredentialStatus()
  };
}

function isMissingCredentialsTable(error: { code?: string | null } | null): boolean {
  // Postgres (42P01) and PostgREST's schema-cache error both occur during a
  // staged rollout before this migration has reached an environment.
  return error?.code === "42P01" || error?.code === "PGRST205";
}

function isMissingProviderConflictTarget(
  error: { code?: string | null; message?: string | null } | null
): boolean {
  // Postgres 42P10: ON CONFLICT has no matching unique constraint — the
  // per-provider migration has not reached this environment yet.
  return (
    error?.code === "42P10" ||
    /no unique or exclusion constraint matching the ON CONFLICT/i.test(error?.message ?? "")
  );
}

function normalizeApiKey(provider: AgentCredentialProvider, value: unknown): string {
  const { label } = PROVIDERS[provider];

  if (typeof value !== "string") {
    throw new Error(`Enter your ${label} API key.`);
  }

  const apiKey = value.trim();
  if (
    apiKey.length < MIN_API_KEY_LENGTH ||
    apiKey.length > MAX_API_KEY_LENGTH ||
    /\s/.test(apiKey)
  ) {
    throw new Error(`Enter a valid ${label} API key.`);
  }

  // Fish Audio ephemeral tokens are single-use, short-lived browser tokens;
  // the server needs a long-lived Classic or Scoped key.
  if (provider === "fish" && apiKey.startsWith("ek-fish-")) {
    throw new Error("Enter a Fish Audio Classic or Scoped API key, not an ephemeral token.");
  }

  return apiKey;
}

function keyHint(apiKey: string): string {
  return `${apiKey.slice(0, 4)}••••••••${apiKey.slice(-4)}`;
}

/**
 * Reel voiceovers call Fish Audio's text-to-speech endpoint, which needs the
 * tts:write scope. A scoped key without it verifies fine but fails at speak
 * time, so catch that here. Responses without scope data are let through.
 */
async function requireFishVoiceScope(response: Response): Promise<void> {
  let scopes: unknown;
  try {
    scopes = ((await response.json()) as { effective_scopes?: unknown }).effective_scopes;
  } catch {
    return;
  }

  if (!Array.isArray(scopes) || scopes.includes("tts:write")) return;
  throw new Error(
    "That Fish Audio key can't make voiceovers. Add the tts:write scope, or use a Classic key."
  );
}

/**
 * Makes a low-cost authenticated request before persisting a personal key.
 * We intentionally never include the provider response in an error because
 * provider errors can echo request context in unexpected ways.
 */
export async function verifyProviderApiKey(
  provider: AgentCredentialProvider,
  value: unknown
): Promise<string> {
  const apiKey = normalizeApiKey(provider, value);
  const { label, verifyUrl } = PROVIDERS[provider];
  let response: Response;

  try {
    response = await fetch(verifyUrl, {
      headers: { Authorization: `Bearer ${apiKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000)
    });
  } catch {
    throw new Error(`Couldn't reach ${label} to verify this key. Try again shortly.`);
  }

  if (response.status === 401 || response.status === 403) {
    throw new Error(`${label} rejected that API key. Check it and try again.`);
  }

  // A rate limit confirms the key was authenticated, and blocking setup would
  // make recovery from a temporarily busy account unnecessarily difficult.
  if (!response.ok && response.status !== 429) {
    throw new Error(`${label} couldn't verify this key right now. Try again shortly.`);
  }

  if (provider === "fish" && response.ok) {
    await requireFishVoiceScope(response);
  }

  return apiKey;
}

export async function verifyGroqApiKey(value: unknown): Promise<string> {
  return verifyProviderApiKey("groq", value);
}

export async function verifyFishApiKey(value: unknown): Promise<string> {
  return verifyProviderApiKey("fish", value);
}

/** Returns safe Settings metadata for every provider — never a full key. */
export async function getAgentCredentialStatus(
  supabase: SupabaseClient,
  userId: string
): Promise<AgentCredentialStatuses> {
  const { data, error } = await supabase
    .from("agent_credentials")
    .select("provider, updated_at, key_hint")
    .eq("user_id", userId);

  if (error) {
    if (isMissingCredentialsTable(error)) return emptyAgentCredentialStatuses();
    throw new Error("Couldn't load your personal AI key status.");
  }

  const statuses = emptyAgentCredentialStatuses();
  const rows = (data ?? []) as Pick<AgentCredentialRow, "provider" | "updated_at" | "key_hint">[];

  for (const row of rows) {
    if (!isAgentCredentialProvider(row.provider)) continue;
    statuses[row.provider] = {
      configured: true,
      provider: row.provider,
      updatedAt: row.updated_at,
      maskedKey: row.key_hint
    };
  }

  return statuses;
}

/** Decrypts in memory only, immediately before an authenticated provider call. */
export async function getUserProviderApiKey(
  supabase: SupabaseClient,
  userId: string,
  provider: AgentCredentialProvider
): Promise<string | null> {
  const { data, error } = await supabase
    .from("agent_credentials")
    .select("provider, encrypted_api_key")
    .eq("user_id", userId)
    .eq("provider", provider)
    .maybeSingle();

  if (error) {
    if (isMissingCredentialsTable(error)) return null;
    throw new Error("Couldn't load your personal AI key.");
  }

  const row = data as Pick<AgentCredentialRow, "provider" | "encrypted_api_key"> | null;
  if (!row || row.provider !== provider || !row.encrypted_api_key) return null;

  try {
    return decryptIfEncrypted(row.encrypted_api_key);
  } catch {
    throw new Error(
      `Your personal ${PROVIDERS[provider].label} key couldn't be decrypted. Save it again in Settings.`
    );
  }
}

export async function getUserGroqApiKey(
  supabase: SupabaseClient,
  userId: string
): Promise<string | null> {
  return getUserProviderApiKey(supabase, userId, "groq");
}

export async function getUserFishApiKey(
  supabase: SupabaseClient,
  userId: string
): Promise<string | null> {
  return getUserProviderApiKey(supabase, userId, "fish");
}

export async function saveUserApiKey(
  supabase: SupabaseClient,
  userId: string,
  provider: AgentCredentialProvider,
  apiKey: string
): Promise<AgentCredentialStatus> {
  let encryptedApiKey: string;
  try {
    encryptedApiKey = ensureEncrypted(apiKey);
  } catch {
    // Do not surface deployment encryption-key configuration to a browser.
    throw new Error("Personal-key storage is unavailable right now. Try again later.");
  }

  const row = {
    user_id: userId,
    provider,
    encrypted_api_key: encryptedApiKey,
    key_hint: keyHint(apiKey),
    updated_at: new Date().toISOString()
  };
  const write = (onConflict: "user_id,provider" | "user_id") =>
    supabase
      .from("agent_credentials")
      .upsert(row, { onConflict })
      .select("provider, updated_at, key_hint")
      .single();

  let { data, error } = await write("user_id,provider");

  if (error && isMissingProviderConflictTarget(error)) {
    // Environments still on the single-row-per-user schema keep saving the
    // Groq key. A second provider needs the per-provider migration.
    if (provider !== "groq") {
      throw new Error("Fish Audio key storage isn't ready yet. Try again shortly.");
    }
    ({ data, error } = await write("user_id"));
  }

  if (error || !data) {
    throw new Error(`Couldn't save your personal ${PROVIDERS[provider].label} key.`);
  }

  const saved = data as Pick<AgentCredentialRow, "provider" | "updated_at" | "key_hint">;
  return {
    configured: true,
    provider,
    updatedAt: saved.updated_at,
    maskedKey: saved.key_hint
  };
}

export async function deleteUserProviderCredential(
  supabase: SupabaseClient,
  userId: string,
  provider: AgentCredentialProvider
): Promise<void> {
  const { error } = await supabase
    .from("agent_credentials")
    .delete()
    .eq("user_id", userId)
    .eq("provider", provider);

  if (error && !isMissingCredentialsTable(error)) {
    throw new Error(`Couldn't remove your personal ${PROVIDERS[provider].label} key.`);
  }
}
