import type { SupabaseClient } from "@supabase/supabase-js";
import type { TaskRow } from "./tasks";

/**
 * Atomically claims a workspace's pending tasks for an agent.
 *
 * The claim is a single conditional UPDATE (pending → dispatched … RETURNING).
 * Postgres guarantees that overlapping polls can't both flip the same row, so
 * each pending task is handed to exactly one poll — the loser's UPDATE simply
 * matches nothing and returns an empty set.
 *
 * Returns the rows this call actually claimed.
 */
export async function claimPendingTasks(
  supabase: SupabaseClient,
  workspaceId: string,
  agentId: string,
  nowIso: string
): Promise<TaskRow[]> {
  const { data, error } = await supabase
    .from("tasks")
    .update({ status: "dispatched", agent_id: agentId, updated_at: nowIso })
    .eq("workspace_id", workspaceId)
    .eq("status", "pending")
    .select("*");

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as TaskRow[];
}
