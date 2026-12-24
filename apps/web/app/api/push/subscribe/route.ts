import type { PushSubscriptionRecord } from "@muse/shared";
import { NextResponse } from "next/server";
import { requireAuth } from "../../../../lib/auth";
import { getSupabaseServiceClient } from "../../../../lib/supabase";
import { requireWorkspaceForUser } from "../../../../lib/workspaces";

type SubscribeBody = {
  workspaceId?: string;
  subscription?: PushSubscriptionRecord;
};

/**
 * POST /api/push/subscribe
 *
 * Registers a browser Web Push subscription for the caller's workspace so
 * Guardian can notify this device about new findings.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = (await request.json()) as SubscribeBody;
    const sub = body.subscription;

    if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
      return NextResponse.json({ error: "A valid push subscription is required." }, { status: 400 });
    }

    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(
      supabase,
      user.id,
      request,
      body.workspaceId ?? null
    );

    const { error } = await supabase
      .from("push_subscriptions")
      .upsert(
        {
          workspace_id: workspace.id,
          endpoint: sub.endpoint,
          keys: sub.keys
        },
        { onConflict: "workspace_id,endpoint" }
      );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to subscribe." }, { status: 500 });
  }
}
