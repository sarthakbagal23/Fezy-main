import { parseCarousel } from "@muse/skills";
import { NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "../../../../lib/guardian";
import { postToLinkedIn } from "../../../../lib/post-publisher";
import { getSupabaseServiceClient } from "../../../../lib/supabase";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const BATCH = 5;

/**
 * GET/POST /api/cron/post
 *
 * Sends posts the user already approved and scheduled once their time has
 * come. Each row is claimed (pending → posting) before sending so overlapping
 * runs can't double-post; a failure is recorded on the row, never retried
 * blindly.
 */
async function handle(request: Request): Promise<NextResponse> {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const supabase = getSupabaseServiceClient();
  const { data: due, error } = await supabase
    .from("scheduled_posts")
    .select("id, workspace_id, text, carousel")
    .eq("status", "pending")
    .lte("scheduled_for", new Date().toISOString())
    .order("scheduled_for", { ascending: true })
    .limit(BATCH);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let posted = 0;
  let failed = 0;

  for (const row of due ?? []) {
    const { data: claimed } = await supabase
      .from("scheduled_posts")
      .update({ status: "posting" })
      .eq("id", row.id)
      .eq("status", "pending")
      .select("id");
    if (!claimed?.length) continue;

    try {
      const carousel = row.carousel ? parseCarousel(row.carousel) : null;
      const result = await postToLinkedIn(supabase, row.workspace_id, { text: row.text, carousel });
      await supabase
        .from("scheduled_posts")
        .update({ status: "posted", posted_at: new Date().toISOString(), post_url: result.postUrl })
        .eq("id", row.id);
      posted += 1;
    } catch (err) {
      failed += 1;
      await supabase
        .from("scheduled_posts")
        .update({ status: "failed", error: (err instanceof Error ? err.message : "Failed").slice(0, 300) })
        .eq("id", row.id);
    }
  }

  return NextResponse.json({ ok: true, due: due?.length ?? 0, posted, failed });
}

export const GET = handle;
export const POST = handle;
