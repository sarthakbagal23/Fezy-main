import type { SkillName, TaskResult } from "@muse/shared";
import { SKILL_NAMES } from "@muse/shared";
import { getSkill, resolveSkillCredentials } from "@muse/skills";
import { NextResponse } from "next/server";
import { requireAuth } from "../../../lib/auth";
import {
  ensureFreshGoogleToken,
  type GoogleCalendarConnectionConfig
} from "../../../lib/google-connection";
import { getSupabaseServiceClient } from "../../../lib/supabase";
import {
  ensureFreshSupabaseToken,
  type SupabaseConnectionConfig
} from "../../../lib/supabase-connection";
import { withoutResultAudio } from "../../../lib/motion-voice";
import { getBrandNotes } from "../../../lib/brand";
import { recordSite } from "../../../lib/sites";
import { saveTrackingKey, trackingEndpoint } from "../../../lib/site-stats";
import { enforceTaskExecutionRateLimit } from "../../../lib/rate-limit";
import { mapTaskRow, type TaskRow } from "../../../lib/tasks";
import { listConnectionsForWorkspace, mapConnectionsForAgent, requireWorkspaceForUser } from "../../../lib/workspaces";
import { isSafeJsonObject, parseJsonBody, RequestBodyError } from "../../../lib/request-body";
import { getUserFishApiKey, getUserGroqApiKey } from "../../../lib/agent-credentials";

// Skill executions are a handful of provider API calls, but give slow upstream
// APIs (GitHub tree walks, Vercel) headroom beyond the 10s default.
export const maxDuration = 60;

type CreateTaskBody = {
  workspaceId?: string;
  skill?: SkillName;
  action?: string;
  params?: Record<string, unknown>;
};

const MAX_TASK_BODY_BYTES = 64_000;

/** Skills whose reel narration is voiced by Fish Audio. */
const USES_FISH: readonly SkillName[] = ["launch-video", "viral-reel"];

/**
 * POST /api/tasks
 *
 * Executes a skill action inline and records it in the `tasks` table as
 * history. There is no queue and no local agent hop — connections are
 * decrypted in memory, the provider API is called, and the result returns in
 * this response.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = await parseJsonBody<CreateTaskBody>(request, MAX_TASK_BODY_BYTES);

    if (!body.skill || !body.action) {
      return NextResponse.json({ error: "Missing skill or action." }, { status: 400 });
    }

    if (!SKILL_NAMES.includes(body.skill)) {
      return NextResponse.json({ error: `Unknown skill "${body.skill}".` }, { status: 400 });
    }

    const skill = getSkill(body.skill);

    if (!skill || !skill.actions.includes(body.action)) {
      return NextResponse.json(
        { error: `Unknown action "${body.action}" for skill "${body.skill}".` },
        { status: 400 }
      );
    }

    if (body.params !== undefined && !isSafeJsonObject(body.params)) {
      return NextResponse.json(
        { error: "Task parameters must be a bounded JSON object." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(
      supabase,
      user.id,
      request,
      body.workspaceId ?? null
    );

    const rate = await enforceTaskExecutionRateLimit(user.id, user.email);

    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "You have run too many actions. Please try again shortly.",
          retryAfterSeconds: rate.retryAfterSeconds
        },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    // Resolve the workspace's connections, refreshing Supabase's OAuth token.
    // Secrets are decrypted in memory only, for the duration of this request.
    const rawConnections = await listConnectionsForWorkspace(supabase, workspace.id);
    const supabaseConnection = rawConnections.find((c) => c.provider === "supabase");

    if (supabaseConnection) {
      try {
        const { config } = await ensureFreshSupabaseToken(
          supabase,
          workspace.id,
          supabaseConnection.config as SupabaseConnectionConfig
        );
        supabaseConnection.config = config;
      } catch (refreshError) {
        console.error("Failed to refresh Supabase token for task:", refreshError);

        // A token we couldn't refresh is a token Supabase will reject. Drop it
        // rather than dispatching it: skills then say "reconnect Supabase"
        // instead of surfacing a bare "Unauthorized" from the Management API.
        // Everything backed by the service role key still works.
        supabaseConnection.config = {
          ...(supabaseConnection.config as Record<string, unknown>),
          accessToken: undefined
        };
      }
    }

    // Google access tokens last an hour; refresh before the skill uses one.
    const googleConnection = rawConnections.find((c) => c.provider === "google-calendar");

    if (googleConnection && body.skill === "calendar-scout") {
      try {
        const { config } = await ensureFreshGoogleToken(
          supabase,
          workspace.id,
          googleConnection.config as GoogleCalendarConnectionConfig
        );
        googleConnection.config = config;
      } catch (refreshError) {
        console.error("Failed to refresh Google token for task:", refreshError);
        // Drop the dead token so the skill says "reconnect" instead of
        // relaying a bare 401 from Google.
        googleConnection.config = {
          ...(googleConnection.config as Record<string, unknown>),
          accessToken: undefined
        };
      }
    }

    const connections = mapConnectionsForAgent(rawConnections);
    const credentials = resolveSkillCredentials(body.skill, connections);

    // AI content skills use a personal Groq key when one is configured. The
    // key is decrypted in memory for this request only. A personal-key failure
    // is returned by the provider; we never silently spend Fezy's key instead.
    const usesGroq = body.skill === "site-launcher" || body.skill === "carousel-maker" || body.skill === "launch-video" || body.skill === "viral-reel";
    if (usesGroq) {
      const personalGroqApiKey = await getUserGroqApiKey(supabase, user.id);
      const groqApiKey = personalGroqApiKey ?? process.env.GROQ_API_KEY;
      if (groqApiKey) credentials.groqApiKey = groqApiKey;
      const brandNotes = await getBrandNotes(supabase, workspace.id);
      if (brandNotes) credentials.brandNotes = brandNotes;
    }

    // Sites Fezy publishes report their visits back here.
    if (body.skill === "site-launcher") {
      const endpoint = trackingEndpoint(process.env.NEXT_PUBLIC_APP_URL);
      if (endpoint) credentials.trackingEndpoint = endpoint;
    }

    // Reel voiceovers use a personal Fish Audio key when one is configured,
    // falling back to the server key. A personal-key failure is reported by
    // the voice step; the video is still returned without narration.
    if (USES_FISH.includes(body.skill)) {
      const personalFishApiKey = await getUserFishApiKey(supabase, user.id);
      const fishApiKey = personalFishApiKey ?? process.env.FISH_API_KEY;
      if (fishApiKey) credentials.fishApiKey = fishApiKey;
    }

    // Calendar Scout only suggests "Do this now?" for things the workspace can
    // actually run, so it needs to know which providers are connected.
    if (body.skill === "calendar-scout") {
      credentials.capabilities = {
        github: Boolean(connections.github),
        vercel: Boolean(connections.vercel),
        supabase: Boolean(connections.supabase)
      };
    }

    let result: TaskResult;

    try {
      result = await skill.execute(body.action, body.params ?? {}, credentials);
    } catch (executionError) {
      result = {
        success: false,
        error:
          executionError instanceof Error
            ? executionError.message
            : "Task execution failed."
      };
    }

    // A site Muse just built has to be recorded, or nothing watches it:
    // Guardian's availability checks key off a Vercel project id, and a
    // Site-Launcher deploy creates a project the workspace connection has never
    // heard of. Best-effort — recording must not fail the build.
    if (body.skill === "site-launcher" && (body.action === "create_site" || body.action === "update_site") && result.success) {
      const data = (result.data ?? {}) as Record<string, unknown>;
      const repo = typeof data.repo === "string" ? data.repo : "";

      // An update that didn't reach Vercel leaves the old address and project in charge.
      if (repo && (body.action === "create_site" || data.deployed === true)) {
        await recordSite(supabase, workspace.id, {
          title: typeof data.productName === "string" ? data.productName : repo,
          idea: typeof body.params?.idea === "string" ? body.params.idea : null,
          repo,
          repoUrl: typeof data.repoUrl === "string" ? data.repoUrl : null,
          siteUrl: typeof data.siteUrl === "string" ? data.siteUrl : null,
          vercelProjectId:
            typeof data.vercelProjectId === "string" ? data.vercelProjectId : null
        });
      }
    }

    // After recording, so a new site has its row. Any publish can carry the
    // key, including "add a waitlist" on a site made before tracking existed.
    if (body.skill === "site-launcher" && result.success) {
      const data = (result.data ?? {}) as Record<string, unknown>;
      if (typeof data.repo === "string" && typeof data.trackingKey === "string") {
        await saveTrackingKey(supabase, workspace.id, data.repo, data.trackingKey);
      }
    }

    // Record the execution as history. Best-effort — a logging failure must
    // not turn a successful action into a client-facing error.
    const { data: taskRow, error: taskError } = await supabase
      .from("tasks")
      .insert({
        workspace_id: workspace.id,
        created_by: user.id,
        skill: body.skill,
        action: body.action,
        params: body.params ?? {},
        status: result.success ? "complete" : "failed",
        // The browser keeps a reel's narration; history only needs the script.
        result: withoutResultAudio(result),
        error: result.success ? null : result.error ?? result.message ?? "Task failed."
      })
      .select("*")
      .single();

    if (taskError) {
      console.error("Failed to record task history:", taskError.message);
    }

    // A clip job's follow-up calls (transcribe / score / rerank) are authorised
    // by this task row, so the browser needs its id.
    if (body.skill === "stream-clipper" && result.success && taskRow?.id) {
      result = { ...result, data: { ...(result.data as Record<string, unknown>), jobId: taskRow.id } };
    }

    return NextResponse.json({
      taskId: taskRow?.id ?? null,
      workspaceId: workspace.id,
      result,
      task: taskRow
        ? mapTaskRow({ ...taskRow, result: taskRow.result as TaskResult | null })
        : null
    });
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to run task." }, { status: 500 });
  }
}

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const { searchParams } = new URL(request.url);
    const taskId = searchParams.get("taskId");

    // No taskId: the caller wants recent history, which is what the dashboard's
    // activity feed renders.
    if (!taskId) {
      const supabase = getSupabaseServiceClient();
      const workspace = await requireWorkspaceForUser(supabase, user.id, request);
      const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") ?? 8)));

      const { data, error } = await supabase
        .from("tasks")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("created_at", { ascending: false })
        .limit(limit);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({
        tasks: (data as TaskRow[]).map((row) =>
          mapTaskRow({ ...row, result: row.result as TaskResult | null })
        )
      });
    }

    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);
    const { data: taskRow, error } = await supabase
      .from("tasks")
      .select("*")
      .eq("id", taskId)
      .eq("workspace_id", workspace.id)
      .single();

    if (error || !taskRow) {
      return NextResponse.json({ error: error?.message ?? "Task not found." }, { status: 404 });
    }

    return NextResponse.json({
      task: mapTaskRow({
        ...taskRow,
        result: taskRow.result as TaskResult | null
      })
    });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to load task." }, { status: 500 });
  }
}
