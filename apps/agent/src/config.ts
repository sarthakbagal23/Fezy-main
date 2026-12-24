import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

export type CredentialStore = {
  supabase?: {
    url: string;
    serviceRoleKey: string;
    accessToken?: string;
  };
  /**
   * GitHub credentials are intentionally absent.
   * The agent never stores a GitHub token — it is always provided by the
   * backend in the task dispatch payload, keeping it server-side only.
   */
  vercel?: {
    token: string;
    projectId: string;
  };
};

export type AgentConfig = {
  agentToken: string;
  workspaceId: string;
  userId: string;
  /** HTTP(S) origin of the Muse backend the agent polls, e.g. https://usemuse.dev */
  backendUrl: string;
  credentials?: CredentialStore;
};

const DEFAULT_BACKEND_URL = "http://localhost:3000";

/**
 * Directory of this module. `import.meta.url` is a real file URL under the
 * headless CLI (native ESM), but is unavailable when this code is bundled into
 * the Electron desktop app's CommonJS output — so resolve it defensively.
 */
function moduleDir(): string | null {
  try {
    if (typeof import.meta !== "undefined" && import.meta.url) {
      return path.dirname(fileURLToPath(import.meta.url));
    }
  } catch {
    /* bundled / no import.meta — fall through */
  }

  return null;
}

const AGENT_DIR = moduleDir() ? path.resolve(moduleDir() as string, "..") : null;

/**
 * Where agent-config.json lives. Prefer MUSE_CONFIG_PATH (set by the desktop
 * app to a writable per-user location); otherwise use the agent package
 * directory (dev / headless CLI).
 */
const CONFIG_PATH =
  process.env.MUSE_CONFIG_PATH ??
  path.join(AGENT_DIR ?? process.cwd(), "agent-config.json");

// Load repo/agent .env files for the headless CLI. Skipped when bundled (the
// desktop app configures itself via MUSE_CONFIG_PATH + pairing).
if (AGENT_DIR) {
  const repoRoot = path.resolve(AGENT_DIR, "..", "..");

  for (const envPath of [
    path.join(repoRoot, ".env"),
    path.join(repoRoot, ".env.local"),
    path.join(repoRoot, "apps", "web", ".env.local"),
    path.join(AGENT_DIR, ".env"),
    path.join(AGENT_DIR, ".env.local")
  ]) {
    dotenv.config({ path: envPath });
  }
}

export function getConfigPath(): string {
  return CONFIG_PATH;
}

export function loadConfig(): AgentConfig | null {
  if (!fs.existsSync(CONFIG_PATH)) {
    return null;
  }

  try {
    const raw = fs.readFileSync(CONFIG_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<AgentConfig>;

    if (!parsed.agentToken) {
      return null;
    }

    return {
      agentToken: parsed.agentToken,
      workspaceId: parsed.workspaceId ?? "",
      userId: parsed.userId ?? "",
      backendUrl: parsed.backendUrl ?? DEFAULT_BACKEND_URL,
      credentials: parsed.credentials ?? {}
    };
  } catch {
    return null;
  }
}

export function saveConfig(config: AgentConfig): void {
  fs.writeFileSync(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, "utf8");
}

export function hasValidConfig(): boolean {
  const config = loadConfig();
  return Boolean(config?.agentToken);
}
