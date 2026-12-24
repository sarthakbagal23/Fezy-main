"use client";

import { ArrowUpRight, CalendarRange } from "lucide-react";
import { useEffect, useState } from "react";
import { getErrorMessage } from "../../lib/api-error";
import { Button } from "../ui/Button";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";
import { ProjectPickerModal, type PickerItem } from "./ProjectPickerModal";

type GoogleState =
  | { status: "loading" }
  | { status: "disconnected" }
  | { status: "connected"; email: string | null; calendarName: string };

type GoogleCalendarConnectionPanelProps = {
  workspaceId: string | null;
  /** Changes after the OAuth callback so this panel never holds a stale
   * disconnected result from its initial render. */
  refreshKey?: string | null;
};

type CalendarItem = PickerItem & { timeZone: string | null };

function workspaceQuery(workspaceId: string | null): string {
  return workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : "";
}

/**
 * Google Calendar connection — powers Calendar Scout. Unlike Vercel and
 * Supabase there is no mandatory pick-a-project step: the primary calendar is
 * selected at connect time, and the picker here only changes it.
 */
export function GoogleCalendarConnectionPanel({
  workspaceId,
  refreshKey
}: GoogleCalendarConnectionPanelProps): JSX.Element {
  const { toast } = useToast();
  const [state, setState] = useState<GoogleState>({ status: "loading" });
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => {
    void loadStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId, refreshKey]);

  async function loadStatus(): Promise<void> {
    setState({ status: "loading" });

    if (!workspaceId) {
      setState({ status: "disconnected" });
      return;
    }

    try {
      const response = await fetch(`/api/workspaces/${workspaceId}/connections`, {
        cache: "no-store"
      });

      if (!response.ok) {
        setState({ status: "disconnected" });
        return;
      }

      const payload = (await response.json()) as {
        connections: Array<{
          provider: string;
          config: { email?: string | null; calendarName?: string; calendarId?: string };
        }>;
      };

      const google = payload.connections.find((c) => c.provider === "google-calendar");

      if (!google) {
        setState({ status: "disconnected" });
        return;
      }

      setState({
        status: "connected",
        email: google.config.email ?? null,
        calendarName: google.config.calendarName ?? google.config.calendarId ?? "Primary"
      });
    } catch {
      setState({ status: "disconnected" });
    }
  }

  function connectOAuth(): void {
    window.location.href = `/api/auth/google${workspaceQuery(workspaceId)}`;
  }

  async function loadCalendars(): Promise<{ items: CalendarItem[]; selectedId: string | null }> {
    const response = await fetch(`/api/auth/google/calendars${workspaceQuery(workspaceId)}`, {
      cache: "no-store"
    });

    if (!response.ok) {
      const payload = (await response.json()) as { error?: string };
      throw new Error(payload.error ?? "Failed to load calendars.");
    }

    const payload = (await response.json()) as {
      calendars: Array<{ id: string; name: string; timeZone: string | null; primary: boolean }>;
      selectedCalendarId: string | null;
    };

    return {
      items: payload.calendars.map((calendar) => ({
        id: calendar.id,
        name: calendar.name,
        subtitle: calendar.primary ? "Primary" : calendar.timeZone ?? undefined,
        timeZone: calendar.timeZone
      })),
      selectedId: payload.selectedCalendarId
    };
  }

  async function saveCalendar(item: PickerItem): Promise<void> {
    const response = await fetch("/api/auth/google/calendars", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        workspaceId,
        calendarId: item.id,
        calendarName: item.name,
        timeZone: (item as CalendarItem).timeZone ?? null
      })
    });

    if (!response.ok) {
      const payload = (await response.json()) as { error?: string };
      throw new Error(payload.error ?? "Failed to save calendar.");
    }
  }

  async function disconnect(): Promise<void> {
    if (!workspaceId) return;

    try {
      const response = await fetch(
        `/api/workspaces/${workspaceId}/connections?provider=google-calendar`,
        { method: "DELETE" }
      );

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "Failed to disconnect.");
      }

      setState({ status: "disconnected" });
      toast({ variant: "success", message: "Google Calendar disconnected." });
    } catch (err) {
      toast({ variant: "error", message: getErrorMessage(err, "Failed to disconnect.") });
    }
  }

  if (state.status === "loading") {
    return (
      <div className="integration-item">
        <img alt="Google Calendar" className="integration-icon" src="/googlecalander.png" />
        <h3 className="integration-title">Google Calendar</h3>
        <Skeleton height={28} width={80} />
      </div>
    );
  }

  return (
    <>
      <div className="integration-item">
        <img alt="Google Calendar" className="integration-icon" src="/googlecalander.png" />
        <h3 className="integration-title">Google Calendar</h3>

        {state.status === "connected" ? (
          <>
            <Button
              className="integration-manage-btn"
              onClick={() => setShowPicker(true)}
              size="sm"
              variant="ghost"
            >
              <CalendarRange size={14} />
              Change calendar
            </Button>
            <span className="integration-connected-badge">Connected</span>
          </>
        ) : (
          <Button className="integration-connect-btn" onClick={connectOAuth} size="sm" variant="secondary">
            Connect <ArrowUpRight size={14} />
          </Button>
        )}
      </div>

      {showPicker ? (
        <ProjectPickerModal
          description="Pick the calendar Fezy should read. You can change it anytime."
          load={loadCalendars}
          save={saveCalendar}
          title="Select a calendar"
          onClose={() => setShowPicker(false)}
          onSaved={() => void loadStatus()}
        />
      ) : null}
    </>
  );
}
