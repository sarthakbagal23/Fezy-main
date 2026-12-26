import type { ConnectionProvider } from "./types.js";

export const SKILL_NAMES = [
  "database-guardian",
  "codebase-patcher",
  "site-launcher",
  "calendar-scout",
  "carousel-maker",
  "launch-video",
  "viral-reel",
  "stream-clipper"
] as const;

/** Skills that were renamed. Saved chats and task history still carry the old id. */
export const RENAMED_SKILLS: Readonly<Record<string, (typeof SKILL_NAMES)[number]>> = {
  "motion-marketing": "launch-video"
};

export const CONNECTION_PROVIDERS: ConnectionProvider[] = [
  "github",
  "supabase",
  "vercel",
  "google-calendar",
  "linkedin"
];

export const TASK_TIMEOUT_MS = 30000;

/** How often the agent polls the backend for pending tasks. */
export const AGENT_POLL_INTERVAL_MS = 2500;

/**
 * Default cadence for the Guardian monitor loop (runs the health checks). The
 * agent may override this with the MONITOR_INTERVAL_MS environment variable.
 */
export const MONITOR_INTERVAL_MS = 5 * 60 * 1000;

/**
 * If an agent hasn't polled within this window it's considered offline. Must be
 * comfortably larger than AGENT_POLL_INTERVAL_MS to tolerate a missed poll.
 */
export const AGENT_STALE_MS = 10000;

export const WORKSPACE_COOKIE_NAME = "muse-workspace-id";

export const WORKSPACE_HEADER_NAME = "x-workspace-id";
