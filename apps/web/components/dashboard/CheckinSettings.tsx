"use client";

import { WORKSPACE_HEADER_NAME } from "@muse/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { getErrorMessage, readApiError } from "../../lib/api-error";
import type { CheckinMessage } from "../../lib/checkin";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { useToast } from "../ui/Toast";
import { useWorkspace } from "../workspace/WorkspaceProvider";
import "./CheckinSettings.css";

type CheckinState = {
  available: boolean;
  enabled: boolean;
  lastSentAt: string | null;
  preview: CheckinMessage | null;
  previewFailed: boolean;
  channels: { email: boolean; push: boolean };
};

/**
 * Turns the weekly check-in on or off, and shows the message it would send
 * today. Off until the user turns it on.
 */
export function CheckinSettings(): JSX.Element {
  const { activeWorkspaceId } = useWorkspace();
  const { toast } = useToast();
  const [state, setState] = useState<CheckinState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Answers for a workspace the user has since left are dropped.
  const current = useRef(activeWorkspaceId);
  current.current = activeWorkspaceId;

  const headers = useCallback((): Record<string, string> => {
    const value: Record<string, string> = { "content-type": "application/json" };
    if (activeWorkspaceId) value[WORKSPACE_HEADER_NAME] = activeWorkspaceId;
    return value;
  }, [activeWorkspaceId]);

  useEffect(() => {
    const workspaceId = activeWorkspaceId;
    setState(null);
    setLoadError(null);

    void (async () => {
      try {
        const res = await fetch("/api/checkin", { cache: "no-store", headers: headers() });
        if (!res.ok) throw new Error(await readApiError(res));
        const data = (await res.json()) as CheckinState;
        if (current.current === workspaceId) setState(data);
      } catch (error) {
        if (current.current === workspaceId) {
          setLoadError(getErrorMessage(error, "Couldn't load the weekly check-in."));
        }
      }
    })();
  }, [activeWorkspaceId, headers]);

  async function toggle(enabled: boolean): Promise<void> {
    const workspaceId = activeWorkspaceId;
    setBusy(true);
    try {
      const res = await fetch("/api/checkin", {
        method: "PUT",
        headers: headers(),
        body: JSON.stringify({ enabled })
      });
      if (!res.ok) throw new Error(await readApiError(res));
      if (current.current === workspaceId) setState((value) => (value ? { ...value, enabled } : value));
      toast({ variant: "success", message: enabled ? "Weekly check-in is on." : "Weekly check-in is off." });
    } catch (error) {
      toast({ variant: "error", message: getErrorMessage(error, "Couldn't save that.") });
    } finally {
      setBusy(false);
    }
  }

  const noChannel = state && !state.channels.email && !state.channels.push;

  return (
    <section className="settings-group" aria-labelledby="checkin-title">
      <div className="settings-group__head">
        <h2 id="checkin-title">Weekly check-in</h2>
        <p>Once a week, Fezy sends your signups and page views with one suggested next step.</p>
      </div>

      <div className="settings-group__items">
        <Card className="checkin-card" padding="md">
          {loadError ? (
            <p className="muted" role="alert">{loadError}</p>
          ) : !state ? (
            <p className="muted" role="status">Loading…</p>
          ) : !state.available ? (
            <p className="muted">Weekly check-ins aren’t set up on this server yet.</p>
          ) : (
            <>
              <div className="checkin-card__row">
                <div>
                  <h3>{state.enabled ? "On" : "Off"}</h3>
                  <p className="muted">
                    {state.lastSentAt
                      ? `Last sent ${new Date(state.lastSentAt).toLocaleDateString()}.`
                      : "Sent by email, and as a notification if you’ve enabled them."}
                  </p>
                </div>
                <Button
                  loading={busy}
                  size="sm"
                  variant={state.enabled ? "ghost" : "primary"}
                  onClick={() => void toggle(!state.enabled)}
                >
                  {state.enabled ? "Turn off" : "Turn on"}
                </Button>
              </div>

              {noChannel ? (
                <p className="muted">This server has no email or notification setup yet, so nothing can be sent.</p>
              ) : null}

              <div className="checkin-preview">
                <h3>If it went out now</h3>
                {state.preview ? (
                  <>
                    <p><strong>{state.preview.subject}</strong></p>
                    <ul>
                      {state.preview.lines.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                    <p><strong>Next step:</strong> {state.preview.nextStep}</p>
                  </>
                ) : (
                  <p className="muted">
                    {state.previewFailed
                      ? "Couldn’t read your numbers just now."
                      : "Nothing to report yet, so nothing would be sent."}
                  </p>
                )}
              </div>
            </>
          )}
        </Card>
      </div>
    </section>
  );
}
