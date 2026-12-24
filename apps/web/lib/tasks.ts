import type { SkillName, Task, TaskResult } from "@muse/shared";
import { WORKSPACE_HEADER_NAME } from "@muse/shared";

export type { Task, TaskResult };

export type TaskRow = {
  id: string;
  workspace_id: string;
  created_by: string | null;
  agent_id: string | null;
  skill: Task["skill"];
  action: string;
  params: Record<string, unknown>;
  status: Task["status"];
  result: TaskResult | null;
  error: string | null;
  created_at: string;
  updated_at: string;
};

export function mapTaskRow(row: TaskRow): Task {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    createdBy: row.created_by ?? undefined,
    agentId: row.agent_id ?? undefined,
    skill: row.skill,
    action: row.action,
    params: row.params,
    status: row.status,
    result: row.result ?? undefined,
    error: row.error ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

type DispatchTaskResponse = {
  taskId: string | null;
  workspaceId?: string;
  /** Present since tasks execute inline on the backend — no queue, no polling. */
  result?: TaskResult;
};

type TaskErrorResponse = {
  error?: string;
  retryAfterSeconds?: unknown;
};

/** Lets the chat show a useful, actionable notice for a blocked execution. */
export class TaskRateLimitError extends Error {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds = 60) {
    super("Your action limit has been reached. Please try again later.");
    this.name = "TaskRateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

type TaskStatusResponse = {
  task: Task;
};

function workspaceHeaders(workspaceId?: string): HeadersInit {
  const headers: Record<string, string> = {
    "content-type": "application/json"
  };

  if (workspaceId) {
    headers[WORKSPACE_HEADER_NAME] = workspaceId;
  }

  return headers;
}

export async function dispatchTask(
  skill: SkillName,
  action: string,
  params: Record<string, unknown>,
  workspaceId?: string
): Promise<DispatchTaskResponse> {
  const response = await fetch("/api/tasks", {
    method: "POST",
    headers: workspaceHeaders(workspaceId),
    body: JSON.stringify({ workspaceId, skill, action, params })
  });

  const payload = (await response.json()) as DispatchTaskResponse | TaskErrorResponse;

  if (response.status === 429) {
    const retryAfterSeconds =
      "retryAfterSeconds" in payload && typeof payload.retryAfterSeconds === "number"
        ? Math.max(1, Math.ceil(payload.retryAfterSeconds))
        : 60;
    throw new TaskRateLimitError(retryAfterSeconds);
  }

  if (!response.ok || !("result" in payload || "taskId" in payload)) {
    throw new Error(
      "error" in payload && payload.error ? payload.error : "Failed to dispatch task."
    );
  }

  return payload as DispatchTaskResponse;
}

export async function pollTask(
  taskId: string,
  workspaceId?: string,
  intervalMs = 1000,
  timeoutMs = 30000
): Promise<TaskResult> {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    const query = new URLSearchParams({ taskId });

    if (workspaceId) {
      query.set("workspaceId", workspaceId);
    }

    const response = await fetch(`/api/tasks?${query.toString()}`, {
      cache: "no-store",
      headers: workspaceId ? { [WORKSPACE_HEADER_NAME]: workspaceId } : undefined
    });

    const payload = (await response.json()) as TaskStatusResponse | { error?: string };

    if (!response.ok || !("task" in payload)) {
      throw new Error(
        "error" in payload && payload.error ? payload.error : "Failed to poll task."
      );
    }

    if (payload.task.status === "complete") {
      return payload.task.result ?? { success: true };
    }

    if (payload.task.status === "failed") {
      // The stored `result.error` carries the skill's real message; the task's
      // top-level `error` may be a generic fallback.
      const detail =
        payload.task.result?.error ?? payload.task.result?.message ?? payload.task.error;
      throw new Error(detail ?? "Task failed.");
    }

    await new Promise((resolve) => window.setTimeout(resolve, intervalMs));
  }

  throw new Error("Task timed out.");
}

export async function runTask(
  skill: SkillName,
  action: string,
  params: Record<string, unknown>,
  workspaceId?: string
): Promise<TaskResult> {
  const dispatched = await dispatchTask(skill, action, params, workspaceId);

  // Tasks execute inline on the backend, so the result arrives with the
  // dispatch response. Failures surface as errors so callers keep one path.
  if (dispatched.result) {
    if (!dispatched.result.success) {
      throw new Error(
        dispatched.result.error ?? dispatched.result.message ?? "Task failed."
      );
    }

    return dispatched.result;
  }

  // Fallback for an older response shape: poll the task record.
  if (dispatched.taskId) {
    return pollTask(dispatched.taskId, workspaceId);
  }

  throw new Error("Task dispatch returned no result.");
}
