import type { Task, TaskResult } from "@muse/shared";
import { getSkill, resolveSkillCredentials } from "@muse/skills";
import { getCredentials } from "./credentials.js";

/**
 * Resolves credentials for a skill execution.
 *
 * Priority:
 * 1. `task.connections` — injected by the backend at dispatch time (highest priority)
 * 2. Local config / env (Vercel, Supabase only — never GitHub)
 *
 * GitHub tokens are always expected to arrive in `task.connections`. The agent
 * never reads a GitHub token from disk or environment variables.
 */
function resolveCredentials(task: Task): Record<string, unknown> {
  const fromConnections = resolveSkillCredentials(task.skill, task.connections);
  const local = getCredentials(task.skill);

  // Backend-injected values win; locally-stored ones only fill gaps.
  return { ...local, ...fromConnections };
}

/**
 * Runs a task and returns its result. The caller (the poller) is responsible for
 * reporting the result back to the backend.
 */
export async function executeTask(task: Task): Promise<TaskResult> {
  try {
    const skill = getSkill(task.skill);

    if (!skill) {
      return { success: false, message: "Unknown skill" };
    }

    if (!skill.actions.includes(task.action)) {
      return {
        success: false,
        message: `Unknown action "${task.action}" for skill "${task.skill}"`
      };
    }

    return await skill.execute(task.action, task.params, resolveCredentials(task));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Task execution failed";
    return { success: false, message };
  }
}
