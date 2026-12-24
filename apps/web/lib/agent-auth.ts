/**
 * Authenticates a request coming from a paired agent (poll / result endpoints).
 *
 * Agents authenticate with their `agent_token` (a UUID minted at pairing time)
 * via `Authorization: Bearer <token>`. This is distinct from `requireAuth`,
 * which validates a human user's Supabase session/JWT.
 */

import type { SupabaseClient } from "@supabase/supabase-js";

export type AgentIdentity = {
  agentId: string;
  workspaceId: string;
};

function unauthorized(): Response {
  return new Response(JSON.stringify({ error: "Unauthorized agent." }), {
    status: 401,
    headers: { "content-type": "application/json" }
  });
}

function extractAgentToken(request: Request): string | null {
  const header = request.headers.get("authorization");

  if (header?.startsWith("Bearer ")) {
    return header.slice(7).trim() || null;
  }

  return request.headers.get("x-agent-token");
}

/**
 * Resolves the agent identity from the request's bearer token. Throws a 401
 * Response if the token is missing or unknown.
 */
export async function requireAgentToken(
  supabase: SupabaseClient,
  request: Request
): Promise<AgentIdentity> {
  const token = extractAgentToken(request);

  if (!token) {
    throw unauthorized();
  }

  const { data: agent, error } = await supabase
    .from("agents")
    .select("id, workspace_id")
    .eq("agent_token", token)
    .maybeSingle<{ id: string; workspace_id: string }>();

  if (error || !agent) {
    throw unauthorized();
  }

  return { agentId: agent.id, workspaceId: agent.workspace_id };
}
