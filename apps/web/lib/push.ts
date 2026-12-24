/**
 * Web Push (VAPID) delivery. Sends notifications to every browser subscription
 * registered for a workspace. No-ops cleanly if VAPID keys aren't configured,
 * so the rest of Guardian works without push set up.
 */

import webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";

export type PushPayload = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
};

type SubscriptionRow = {
  id: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

let configured: boolean | null = null;

function isConfigured(): boolean {
  if (configured !== null) {
    return configured;
  }

  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;

  if (!publicKey || !privateKey) {
    configured = false;
    return false;
  }

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ?? "mailto:faiz@usemuse.dev",
    publicKey,
    privateKey
  );
  configured = true;
  return true;
}

/**
 * Sends `payload` to all of a workspace's push subscriptions. Expired
 * subscriptions (404/410) are pruned. Returns the number delivered.
 */
export async function sendPushToWorkspace(
  supabase: SupabaseClient,
  workspaceId: string,
  payload: PushPayload
): Promise<number> {
  if (!isConfigured()) {
    return 0;
  }

  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, keys")
    .eq("workspace_id", workspaceId);

  if (error || !data) {
    return 0;
  }

  const subscriptions = data as SubscriptionRow[];
  let delivered = 0;

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          JSON.stringify(payload)
        );
        delivered += 1;
      } catch (err) {
        const statusCode = (err as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          // Subscription is gone — prune it so we stop trying.
          await supabase.from("push_subscriptions").delete().eq("id", sub.id);
        } else {
          console.error("Push send failed:", err instanceof Error ? err.message : err);
        }
      }
    })
  );

  return delivered;
}
