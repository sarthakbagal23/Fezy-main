"use client";

import { CAROUSEL_SIZE, WORKSPACE_HEADER_NAME, type Carousel } from "@muse/shared";
import { Send } from "lucide-react";
import { useState } from "react";
import { getErrorMessage } from "../../lib/api-error";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { useWorkspace } from "../workspace/WorkspaceProvider";
import { CarouselSlideView } from "./CarouselSlideView";

const THUMB_WIDTH = 120;
const THUMB_SCALE = THUMB_WIDTH / CAROUSEL_SIZE.width;

/** Default value for a <input type="datetime-local">, one hour out, in local time. */
function defaultWhen(): string {
  const d = new Date(Date.now() + 3600_000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * "Post it" for a carousel. Opens a preview of exactly what will go out, with
 * the caption editable. Nothing is sent until the confirm button is pressed;
 * that press is the approval the API requires.
 */
export function PostToLinkedIn({ carousel }: { carousel: Carousel }): JSX.Element {
  const { toast } = useToast();
  const { activeWorkspaceId } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(carousel.caption ?? "");
  const [schedule, setSchedule] = useState(false);
  const [when, setWhen] = useState(defaultWhen);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ url: string | null; scheduled: boolean } | null>(null);

  async function approve(): Promise<void> {
    setBusy(true);
    try {
      const headers: Record<string, string> = { "content-type": "application/json" };
      if (activeWorkspaceId) headers[WORKSPACE_HEADER_NAME] = activeWorkspaceId;
      const res = await fetch("/api/post", {
        method: "POST",
        headers,
        body: JSON.stringify({
          approved: true,
          text,
          carousel,
          scheduledFor: schedule ? new Date(when).toISOString() : null
        })
      });
      const data = (await res.json()) as { error?: string; url?: string | null; scheduled?: boolean };
      if (!res.ok) throw new Error(data.error ?? "Couldn't post.");
      setDone({ url: data.url ?? null, scheduled: Boolean(data.scheduled) });
      toast({ variant: "success", message: data.scheduled ? "Scheduled on LinkedIn." : "Posted to LinkedIn." });
    } catch (err) {
      toast({ variant: "error", message: getErrorMessage(err, "Couldn't post.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => { setDone(null); setOpen(true); }}>
        <Send size={13} /> Post it
      </Button>
      <Modal
        open={open}
        title="Post to LinkedIn"
        dismissible={!busy}
        onClose={() => setOpen(false)}
        footer={
          done ? (
            <Button onClick={() => setOpen(false)}>Close</Button>
          ) : (
            <Button loading={busy} disabled={busy || !text.trim() || (schedule && !when)} onClick={() => void approve()}>
              {schedule ? "Approve and schedule" : "Approve and post now"}
            </Button>
          )
        }
      >
        {done ? (
          <p>
            {done.scheduled ? "Scheduled. It goes out at the next daily run after that time." : "Posted."}{" "}
            {done.url ? (
              <a href={done.url} rel="noreferrer" target="_blank">View it on LinkedIn</a>
            ) : null}
          </p>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            <p className="muted">This is exactly what will be posted. Nothing goes out until you approve below.</p>
            <div style={{ display: "flex", gap: 8, overflowX: "auto" }}>
              {carousel.slides.map((_, index) => (
                <div key={index} style={{ width: THUMB_WIDTH, height: CAROUSEL_SIZE.height * THUMB_SCALE, flex: "none", overflow: "hidden", borderRadius: 6 }}>
                  <div style={{ transform: `scale(${THUMB_SCALE})`, transformOrigin: "top left" }}>
                    <CarouselSlideView carousel={carousel} index={index} />
                  </div>
                </div>
              ))}
            </div>
            <label style={{ display: "grid", gap: 4 }}>
              <span>Caption</span>
              <textarea maxLength={3000} rows={6} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input checked={schedule} type="checkbox" onChange={(e) => setSchedule(e.target.checked)} />
              Schedule for later
            </label>
            {schedule ? (
              <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            ) : null}
          </div>
        )}
      </Modal>
    </>
  );
}
