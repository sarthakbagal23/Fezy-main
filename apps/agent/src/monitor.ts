/**
 * Guardian monitor loop. Independent of the task poll loop (`poller.ts`), this
 * runs the registered checks on a slower cadence and reports what it finds to
 * the backend, which reconciles the results into the `findings` table.
 *
 * Each tick:
 *   1. POST /api/agent/connections → fetch the workspace's credentials
 *      (the backend is the credential vault; the agent doesn't hold them at rest)
 *   2. run every check against those credentials
 *   3. POST /api/agent/findings → the full snapshot of what's currently wrong,
 *      plus which checks actually completed, so the backend can safely
 *      auto-resolve findings that have disappeared without misfiring on a check
 *      that merely errored this tick.
 */

import type { MonitorFinding, WorkspaceConnections } from "@muse/shared";
import { MONITOR_INTERVAL_MS } from "@muse/shared";
import { loadChecks } from "@muse/skills";
import { getAgentToken, getBackendUrl } from "./credentials.js";

let monitorTimer: NodeJS.Timeout | null = null;
let running = false;
let stopped = true;

/** Resolves the tick interval, honoring the MONITOR_INTERVAL_MS override. */
function resolveIntervalMs(): number {
  const raw = process.env.MONITOR_INTERVAL_MS;
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : MONITOR_INTERVAL_MS;
}

function authHeaders(): Record<string, string> {
  return {
    "content-type": "application/json",
    authorization: `Bearer ${getAgentToken()}`
  };
}

async function fetchConnections(): Promise<WorkspaceConnections | null> {
  try {
    const response = await fetch(`${getBackendUrl()}/api/agent/connections`, {
      method: "POST",
      headers: authHeaders()
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as { connections?: WorkspaceConnections };
    return payload.connections ?? {};
  } catch {
    return null;
  }
}

async function reportFindings(findings: MonitorFinding[], checkedIds: string[]): Promise<void> {
  try {
    await fetch(`${getBackendUrl()}/api/agent/findings`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ findings, checkedIds })
    });
  } catch (error) {
    console.error(
      "Failed to report findings:",
      error instanceof Error ? error.message : error
    );
  }
}

async function tick(): Promise<void> {
  if (running || stopped) {
    return;
  }

  running = true;

  try {
    const connections = await fetchConnections();

    // Couldn't get credentials — skip entirely rather than report an empty
    // snapshot, which would wrongly resolve every open finding.
    if (!connections) {
      return;
    }

    const findings: MonitorFinding[] = [];
    const checkedIds: string[] = [];

    for (const check of loadChecks()) {
      try {
        const result = await check.run(connections);
        findings.push(...result);
        // Only a check that completed is eligible to auto-resolve its own
        // stale findings. A check that threw is omitted so its findings persist.
        checkedIds.push(check.id);
      } catch (error) {
        console.error(
          `Check "${check.id}" failed:`,
          error instanceof Error ? error.message : error
        );
      }
    }

    await reportFindings(findings, checkedIds);
  } finally {
    running = false;
  }
}

/** Starts the monitor loop. Safe to call repeatedly. */
export function startMonitor(): void {
  if (monitorTimer) {
    return;
  }

  stopped = false;
  void tick();
  monitorTimer = setInterval(() => void tick(), resolveIntervalMs());
}

/** Stops the monitor loop. */
export function stopMonitor(): void {
  stopped = true;

  if (monitorTimer) {
    clearInterval(monitorTimer);
    monitorTimer = null;
  }
}
