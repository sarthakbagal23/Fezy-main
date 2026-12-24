import { NextResponse } from "next/server";
import { requireAuth } from "../../../lib/auth";
import { getSupabaseServiceClient } from "../../../lib/supabase";
import { requireWorkspaceForUser } from "../../../lib/workspaces";
import { getSkillRouterMetadata } from "../../../lib/skills";
import { enforceAgentRequestRateLimit } from "../../../lib/rate-limit";
import { resolveIntent } from "../../../lib/services/intent-router";
import { parseJsonBody, RequestBodyError } from "../../../lib/request-body";
import { getUserGroqApiKey } from "../../../lib/agent-credentials";

type IntentRequestBody = {
  request?: unknown;
  workspaceId?: unknown;
  /** A small client-side trace used only to resolve a direct follow-up. */
  recentContext?: unknown;
};

const MAX_INTENT_BODY_BYTES = 12_000;
const MAX_INTENT_REQUEST_CHARS = 4_000;

function parseRecentContext(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim().slice(0, 500))
    .filter(Boolean)
    .slice(-4);
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const rate = await enforceAgentRequestRateLimit(user.id, user.email);

    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "You have sent too many requests. Please try again shortly.",
          retryAfterSeconds: rate.retryAfterSeconds
        },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    const supabase = getSupabaseServiceClient();

    const body = await parseJsonBody<IntentRequestBody>(request, MAX_INTENT_BODY_BYTES);

    if (
      typeof body.request !== "string" ||
      !body.request.trim() ||
      body.request.length > MAX_INTENT_REQUEST_CHARS
    ) {
      return NextResponse.json(
        { error: `request must be a non-empty string up to ${MAX_INTENT_REQUEST_CHARS} characters.` },
        { status: 400 }
      );
    }

    const workspaceId = typeof body.workspaceId === "string" ? body.workspaceId : null;
    const workspace = await requireWorkspaceForUser(supabase, user.id, request, workspaceId);
    const personalGroqApiKey = await getUserGroqApiKey(supabase, user.id);

    const availableSkills = getSkillRouterMetadata();
    const result = await resolveIntent(
      body.request,
      workspace.name,
      availableSkills,
      parseRecentContext(body.recentContext),
      { apiKey: personalGroqApiKey ?? undefined }
    );

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Response) {
      return error as unknown as NextResponse;
    }

    const message = error instanceof Error ? error.message : "Failed to resolve intent.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
