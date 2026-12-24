"use client";

import { Bell, BellOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { getErrorMessage } from "../../lib/api-error";
import {
  disablePush,
  enablePush,
  fetchPushPublicKey,
  isPushSubscribed,
  isPushSupported
} from "../../lib/push-client";
import { Button } from "../ui/Button";
import { useToast } from "../ui/Toast";
import { useWorkspace } from "../workspace/WorkspaceProvider";

/**
 * Enables/disables Web Push for this device. Hidden entirely when the browser
 * doesn't support push or when the server has no VAPID keys configured.
 *
 * The subscription mechanics live in lib/push-client so this and the onboarding
 * ask can't drift apart.
 */
export function NotificationsToggle(): JSX.Element | null {
  const { activeWorkspaceId } = useWorkspace();
  const { toast } = useToast();
  const [supported, setSupported] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const ok = isPushSupported();
    setSupported(ok);

    if (!ok) return;

    void (async () => {
      setPublicKey(await fetchPushPublicKey());
      setSubscribed(await isPushSubscribed());
    })();
  }, []);

  const enable = useCallback(async () => {
    if (!publicKey) {
      toast({ variant: "error", message: "Push isn't configured on the server." });
      return;
    }

    setBusy(true);
    try {
      const outcome = await enablePush(publicKey, activeWorkspaceId ?? undefined);

      if (outcome === "denied") {
        toast({ variant: "error", message: "Notifications were blocked in the browser." });
        return;
      }

      setSubscribed(true);
      toast({ variant: "success", message: "Notifications enabled on this device." });
    } catch (error) {
      toast({ variant: "error", message: getErrorMessage(error, "Couldn't enable notifications.") });
    } finally {
      setBusy(false);
    }
  }, [publicKey, activeWorkspaceId, toast]);

  const disable = useCallback(async () => {
    setBusy(true);
    try {
      await disablePush(activeWorkspaceId ?? undefined);
      setSubscribed(false);
      toast({ message: "Notifications disabled on this device." });
    } catch (error) {
      toast({ variant: "error", message: getErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  }, [activeWorkspaceId, toast]);

  // Hide until we know push is both supported and server-configured.
  if (!supported || !publicKey) {
    return null;
  }

  return subscribed ? (
    <Button size="sm" variant="ghost" loading={busy} onClick={() => void disable()}>
      <BellOff size={14} /> Notifications on
    </Button>
  ) : (
    <Button size="sm" variant="secondary" loading={busy} onClick={() => void enable()}>
      <Bell size={14} /> Enable notifications
    </Button>
  );
}
