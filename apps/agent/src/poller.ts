/**
 * Polling transport. Instead of holding a WebSocket open, the agent checks in
 * with the backend every few seconds over plain HTTPS:
 *
 *   POST {backendUrl}/api/agent/poll   → claim any pending tasks (credentials
 *                                        injected by the backend)
 *   run each task
 *   POST {backendUrl}/api/agent/result → report the outcome
 *
 * This keeps the whole system serverless-friendly (no persistent server to
 * host) — the backend can live on Vercel's free tier. `getConnectionStatus` /
 * `onConnectionStatusChange` mirror the old socket API so the runtime and the
 * desktop app don't care which transport is used.
 */

import os from "node:os";
import type { Task, TaskResult } from "@muse/shared";
import { AGENT_POLL_INTERVAL_MS } from "@muse/shared";
import { getAgentToken, getBackendUrl } from "./credentials.js";
import { executeTask } from "./executor.js";

const AGENT_VERSION = "0.1.0";

export type AgentConnectionStatus = "disconnected" | "connecting" | "connected";

let connectionStatus: AgentConnectionStatus = "disconnected";
const statusListeners = new Set<(status: AgentConnectionStatus) => void>();

let pollTimer: NodeJS.Timeout | null = null;
let polling = false;
let stopped = true;

export function getConnectionStatus(): AgentConnectionStatus {
  return connectionStatus;
}

export function onConnectionStatusChange(
  listener: (status: AgentConnectionStatus) => void
): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

function setStatus(next: AgentConnectionStatus): void {
  if (connectionStatus === next) {
    return;
  }

  connectionStatus = next;

  for (const listener of statusListeners) {
    listener(next);
  }
}

async function postResult(taskId: string, result: TaskResult): Promise<void> {
  const backendUrl = getBackendUrl();

  try {
    await fetch(`${backendUrl}/api/agent/result`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${getAgentToken()}`
      },
      body: JSON.stringify({ taskId, result })
    });
  } catch (error) {
    console.error(
      `Failed to report result for task ${taskId}:`,
      error instanceof Error ? error.message : error
    );
  }
}

async function pollOnce(): Promise<void> {
  if (polling || stopped) {
    return;
  }

  polling = true;

  try {
    const backendUrl = getBackendUrl();
    const response = await fetch(`${backendUrl}/api/agent/poll`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${getAgentToken()}`
      },
      body: JSON.stringify({ machineName: os.hostname(), version: AGENT_VERSION })
    });

    if (!response.ok) {
      // 401 → bad/revoked token; anything else → transient. Either way we're not
      // "connected" until a poll succeeds.
      setStatus("connecting");
      return;
    }

    setStatus("connected");

    const payload = (await response.json()) as { tasks?: Task[] };
    const tasks = payload.tasks ?? [];

    for (const task of tasks) {
      const result = await executeTask(task);
      await postResult(task.id, result);
    }
  } catch {
    // Network error — keep trying on the next tick.
    setStatus("connecting");
  } finally {
    polling = false;
  }
}

/** Starts the poll loop. Safe to call repeatedly. */
export function startPolling(): void {
  if (pollTimer) {
    return;
  }

  stopped = false;
  setStatus("connecting");
  void pollOnce();
  pollTimer = setInterval(() => void pollOnce(), AGENT_POLL_INTERVAL_MS);
}

/** Stops the poll loop. */
export function stopPolling(): void {
  stopped = true;

  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }

  setStatus("disconnected");
}
