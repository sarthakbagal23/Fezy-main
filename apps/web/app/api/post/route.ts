import { NextResponse } from "next/server";
import { requireAuth } from "../../../lib/auth";
import { parsePostRequest, PostRequestError } from "../../../lib/post-request";
import { postToLinkedIn } from "../../../lib/post-publisher";
import { parseJsonBody, RequestBodyError } from "../../../lib/request-body";
import { getSupabaseServiceClient } from "../../../lib/supabase";
import { requireWorkspaceForUser } from "../../../lib/workspaces";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/post
 *
 * Body: { text, carousel?, scheduledFor?, approved: true }.
 * `approved: true` is sent only by the confirm button on the preview — the
 * request is rejected without it. With `scheduledFor` the post is queued and
 * the cron sweep sends it; otherwise it goes out now.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const parsed = parsePostRequest(await parseJsonBody<unknown>(request, 128_000));
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);

    if (parsed.scheduledFor) {
      const { data, error } = await supabase
        .from("scheduled_posts")
        .insert({
          workspace_id: workspace.id,
          created_by: user.id,
          provider: "linkedin",
          text: parsed.text,
          carousel: parsed.carousel,
          scheduled_for: parsed.scheduledFor.toISOString()
        })
        .select("id, scheduled_for")
        .single();
      if (error || !data) throw new Error(error?.message ?? "Couldn't schedule the post.");
      return NextResponse.json({ scheduled: true, id: data.id, scheduledFor: data.scheduled_for });
    }

    try {
      const result = await postToLinkedIn(supabase, workspace.id, parsed);
      await supabase.from("scheduled_posts").insert({
        workspace_id: workspace.id,
        created_by: user.id,
        provider: "linkedin",
        text: parsed.text,
        carousel: parsed.carousel,
        scheduled_for: new Date().toISOString(),
        status: "posted",
        posted_at: new Date().toISOString(),
        post_url: result.postUrl
      });
      return NextResponse.json({ posted: true, url: result.postUrl });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Couldn't post." },
        { status: 502 }
      );
    }
  } catch (error) {
    if (error instanceof PostRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof RequestBodyError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof Response) return error as NextResponse;
    console.error("Post failed:", error);
    return NextResponse.json({ error: "Couldn't post." }, { status: 500 });
  }
}

/** GET /api/post — recent posts and the ones still waiting, newest first. */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);
    const { data, error } = await supabase
      .from("scheduled_posts")
      .select("id, text, status, scheduled_for, posted_at, post_url, error")
      .eq("workspace_id", workspace.id)
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) throw new Error(error.message);
    return NextResponse.json({ posts: data ?? [] });
  } catch (error) {
    if (error instanceof Response) return error as NextResponse;
    return NextResponse.json({ error: "Failed to load posts." }, { status: 500 });
  }
}
