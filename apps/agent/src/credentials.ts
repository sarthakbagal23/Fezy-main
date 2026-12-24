import type { SkillName } from "@muse/shared";
import { loadConfig, saveConfig, type AgentConfig, type CredentialStore } from "./config.js";

/**
 * Credential keys that can be stored locally in agent-config.json.
 *
 * NOTE: GitHub credentials are intentionally excluded. The agent never holds
 * a GitHub access token. GitHub-authenticated requests are made by the backend,
 * which injects credentials into each task dispatch payload. This keeps the
 * user's GitHub token isolated to the server.
 */
const SKILL_CREDENTIAL_KEYS: Record<SkillName, (keyof CredentialStore)[]> = {
  "database-guardian": ["supabase"],
  "codebase-patcher": ["vercel"], // GitHub removed — backend-only
  "site-launcher": [], // GitHub + Vercel + Groq are all backend-injected
  "calendar-scout": [], // Google token is refreshed and injected by the backend
  "carousel-maker": [], // Groq key is backend-injected; no user connection
  "launch-video": [], // Groq key is backend-injected; no user connection
  "viral-reel": [], // Groq key is backend-injected; no user connection
  "stream-clipper": [] // Groq key is backend-injected; no user connection
};

export function getAgentToken(): string {
  const config = loadConfig();

  if (!config?.agentToken) {
    throw new Error("Agent token is not configured.");
  }

  return config.agentToken;
}

export function getBackendUrl(): string {
  return loadConfig()?.backendUrl ?? "http://localhost:3000";
}

/**
 * Returns locally-stored credentials for a skill.
 *
 * For `codebase-patcher`, GitHub credentials are NOT returned here — they are
 * injected by the backend in the task dispatch payload. If a task arrives
 * without a GitHub token in its connections, the skill will fail cleanly with
 * an informative error rather than silently using a locally-stored secret.
 *
 * Vercel credentials can still be stored locally as they are less sensitive
 * (deploy-trigger only, no repository write access from this path).
 */
export function getCredentials(skill: SkillName): Record<string, unknown> {
  const config = loadConfig();
  const credentials = config?.credentials ?? {};

  if (skill === "database-guardian") {
    const supabase = credentials.supabase;
    const url = supabase?.url ?? process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = supabase?.serviceRoleKey ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
    const accessToken = supabase?.accessToken ?? process.env.SUPABASE_ACCESS_TOKEN;

    if (!url || !serviceRoleKey) {
      return {};
    }

    return { url, serviceRoleKey, accessToken };
  }

  if (skill === "codebase-patcher") {
    const result: Record<string, unknown> = {};

    // Vercel can come from local config — it's a deploy-trigger credential only
    const vercelToken = credentials.vercel?.token ?? process.env.VERCEL_TOKEN;
    const vercelProjectId = credentials.vercel?.projectId ?? process.env.VERCEL_PROJECT_ID;

    if (vercelToken) {
      result.vercelToken = vercelToken;
    }

    if (vercelProjectId) {
      result.vercelProjectId = vercelProjectId;
    }

    // GitHub token is intentionally NOT read from local config or env.
    // It is always injected by the backend via the task dispatch payload.
    return result;
  }

  return {};
}

export function saveCredentials(skill: SkillName, creds: object): void {
  const existing = loadConfig();
  const config: AgentConfig = existing ?? {
    agentToken: "",
    workspaceId: "",
    userId: "",
    backendUrl: "http://localhost:3000",
    credentials: {}
  };

  config.credentials = config.credentials ?? {};
  const keys = SKILL_CREDENTIAL_KEYS[skill];

  for (const key of keys) {
    const value = (creds as Record<string, unknown>)[key];

    if (value !== undefined) {
      (config.credentials as Record<string, unknown>)[key] = value;
    }
  }

  saveConfig(config);
}

export function updateConfig(partial: Partial<AgentConfig>): AgentConfig {
  const existing = loadConfig();
  const config: AgentConfig = {
    agentToken: partial.agentToken ?? existing?.agentToken ?? "",
    workspaceId: partial.workspaceId ?? existing?.workspaceId ?? "",
    userId: partial.userId ?? existing?.userId ?? "",
    backendUrl: partial.backendUrl ?? existing?.backendUrl ?? "http://localhost:3000",
    credentials: partial.credentials ?? existing?.credentials ?? {}
  };

  saveConfig(config);
  return config;
}
