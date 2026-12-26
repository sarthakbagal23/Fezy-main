"use client";

import { WORKSPACE_HEADER_NAME, type IntentResult, type TaskResult } from "@muse/shared";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Skeleton } from "../ui/Skeleton";
import { useWorkspace } from "../workspace/WorkspaceProvider";
import { ChatResult } from "./ChatResult";
import "./drafts.css";

type Draft = {
  id: string;
  skill: IntentResult["skill"];
  action: string;
  params: Record<string, unknown> | null;
  result: TaskResult | null;
  created_at: string;
};

const NAMES: Record<string, string> = {
  "site-launcher": "Site",
  "carousel-maker": "Carousel",
  "launch-video": "Video",
  "viral-reel": "Reel"
};

const CHAT_KEY = "fezy:agent-chat";

function describe(draft: Draft): string {
  const params = draft.params ?? {};
  const text = [params.request, params.idea, params.instruction, params.url].find((v) => typeof v === "string" && v);
  return typeof text === "string" ? text : draft.result?.message ?? "";
}

/** Everything Fezy has made, to look over and send back to chat for changes. */
export function DraftsPage(): JSX.Element {
  const router = useRouter();
  const { activeWorkspaceId } = useWorkspace();
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setDrafts(null);
    setFailed(false);
    const headers: Record<string, string> = {};
    if (activeWorkspaceId) headers[WORKSPACE_HEADER_NAME] = activeWorkspaceId;
    fetch("/api/drafts", { cache: "no-store", headers })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const data = (await res.json()) as { drafts: Draft[] };
        if (!current) return;
        setDrafts(data.drafts);
        setOpen(data.drafts[0]?.id ?? null);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [activeWorkspaceId]);

  /** Puts the draft at the end of the chat, so "make it pink" is about this one. */
  function editInChat(draft: Draft): void {
    try {
      const stored = JSON.parse(sessionStorage.getItem(CHAT_KEY) ?? "[]") as unknown[];
      stored.push({
        id: `draft-${draft.id}-${Date.now()}`,
        role: "assistant",
        kind: "intent",
        intent: { skill: draft.skill, action: draft.action, parameters: draft.params ?? {} },
        status: "done",
        result: draft.result
      });
      sessionStorage.setItem(CHAT_KEY, JSON.stringify(stored.slice(-30)));
    } catch {
      // Storage is full or blocked: the chat still opens.
    }
    router.push("/dashboard/agent");
  }

  return (
    <div className="drafts">
      <header>
        <h1>Drafts</h1>
        <p className="muted">Look over what Fezy made. Open one in chat to change it, then download or publish it.</p>
      </header>

      {failed ? <p className="muted">Couldn&rsquo;t load your drafts. Refresh to try again.</p> : null}
      {!drafts && !failed ? <Skeleton height={160} /> : null}
      {drafts?.length === 0 ? (
        <Card padding="md">
          <p>Nothing here yet. Ask the agent for a page, carousel or reel and it shows up here.</p>
          <Button size="sm" type="button" onClick={() => router.push("/dashboard/agent")}>Make something</Button>
        </Card>
      ) : null}

      {drafts?.map((draft) => (
        <Card key={draft.id} padding="md">
          <div className="drafts__head">
            <div>
              <strong>{NAMES[draft.skill] ?? draft.skill}</strong>
              <p className="muted">{new Date(draft.created_at).toLocaleString()} · {describe(draft).slice(0, 120)}</p>
            </div>
            <div className="drafts__actions">
              <Button size="sm" type="button" variant="secondary" onClick={() => setOpen(open === draft.id ? null : draft.id)}>
                {open === draft.id ? "Hide" : "Preview"}
              </Button>
              <Button size="sm" type="button" onClick={() => editInChat(draft)}>Edit in chat</Button>
            </div>
          </div>
          {open === draft.id && draft.result ? <ChatResult result={draft.result} resultKey={`draft-${draft.id}`} /> : null}
        </Card>
      ))}
    </div>
  );
}
