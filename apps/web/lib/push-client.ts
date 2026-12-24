/**
 * Browser-side Web Push subscription.
 *
 * Extracted so the Guardian toggle and the onboarding "get notified" ask share
 * one implementation — two copies of the VAPID/subscribe dance would drift, and
 * a permission prompt is the last thing that should behave differently in two
 * places.
 */

import { WORKSPACE_HEADER_NAME } from "@muse/shared";
import { readApiError } from "./api-error";

/** Converts a base64url VAPID public key into the BufferSource the API expects. */
function urlBase64ToUint8Array(base64: string): BufferSource {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(normalized);
  const buffer = new ArrayBuffer(raw.length);
  const view = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) {
    view[i] = raw.charCodeAt(i);
  }
  return view;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/** The server's VAPID public key, or null when push isn't configured. */
export async function fetchPushPublicKey(): Promise<string | null> {
  try {
    const res = await fetch("/api/push/vapid");
    const data = (await res.json()) as { publicKey?: string | null };
    return data.publicKey ?? null;
  } catch {
    return null;
  }
}

export async function isPushSubscribed(): Promise<boolean> {
  if (!isPushSupported()) return false;

  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    return Boolean(sub);
  } catch {
    return false;
  }
}

export type EnablePushOutcome = "granted" | "denied";

/**
 * Requests notification permission and registers the subscription.
 *
 * Returns "denied" for a refused prompt (a normal choice, not an error) and
 * throws only when something actually broke.
 */
export async function enablePush(
  publicKey: string,
  workspaceId?: string
): Promise<EnablePushOutcome> {
  const permission = await Notification.requestPermission();

  if (permission !== "granted") {
    return "denied";
  }

  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;

  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey)
  });

  const json = sub.toJSON();
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (workspaceId) headers[WORKSPACE_HEADER_NAME] = workspaceId;

  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers,
    body: JSON.stringify({
      workspaceId,
      subscription: { endpoint: json.endpoint, keys: json.keys }
    })
  });

  if (!res.ok) {
    throw new Error(await readApiError(res));
  }

  return "granted";
}

export async function disablePush(workspaceId?: string): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;

  if (!sub) return;

  const { endpoint } = sub;
  await sub.unsubscribe();

  const headers: Record<string, string> = { "content-type": "application/json" };
  if (workspaceId) headers[WORKSPACE_HEADER_NAME] = workspaceId;

  await fetch("/api/push/unsubscribe", {
    method: "POST",
    headers,
    body: JSON.stringify({ workspaceId, endpoint })
  });
}
