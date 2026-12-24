/**
 * Reusable agent runtime shared by the headless CLI (`index.ts`) and the
 * Electron desktop app. Keeps all the connection/skill wiring in one place so
 * both hosts behave identically — the only difference is how they collect the
 * pairing token (terminal env vars vs. a `muse://` deep link).
 *
 * The transport is HTTPS polling (see `poller.ts`); the runtime API below is
 * transport-agnostic so hosts don't need to know how tasks arrive.
 */

import { loadSkillRegistry } from "@muse/skills";
import { hasValidConfig, loadConfig } from "./config.js";
import { updateConfig } from "./credentials.js";
import { startMonitor, stopMonitor } from "./monitor.js";
import { startPolling, stopPolling } from "./poller.js";

export type { AgentConnectionStatus } from "./poller.js";
export { getConnectionStatus, onConnectionStatusChange } from "./poller.js";

/** Whether the agent has a saved pairing token. */
export function isPaired(): boolean {
  return hasValidConfig();
}

/** The workspace/backend this agent is bound to (if any). */
export function getPairingInfo(): { workspaceId: string; backendUrl: string } | null {
  const config = loadConfig();

  if (!config?.agentToken) {
    return null;
  }

  return { workspaceId: config.workspaceId, backendUrl: config.backendUrl };
}

/**
 * Applies a new pairing (token + backend URL) and (re)starts polling.
 * Used by the desktop app when it captures a `muse://paired` deep link.
 */
export function applyPairing(pairing: { token: string; url?: string }): void {
  updateConfig({
    agentToken: pairing.token,
    ...(pairing.url ? { backendUrl: pairing.url } : {})
  });

  stopAgent();
  startAgent();
}

/**
 * Loads skills and starts polling the backend. Returns the number of loaded
 * skills. No-op if the agent isn't paired yet.
 */
export function startAgent(): number {
  if (!hasValidConfig()) {
    return 0;
  }

  const registry = loadSkillRegistry();
  startPolling();
  startMonitor();

  return Object.keys(registry).length;
}

/** Stops polling and monitoring the backend. */
export function stopAgent(): void {
  stopPolling();
  stopMonitor();
}
