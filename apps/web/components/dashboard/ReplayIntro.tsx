"use client";

import { WORKSPACE_HEADER_NAME } from "@muse/shared";
import { RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { getErrorMessage } from "../../lib/api-error";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { useToast } from "../ui/Toast";
import { useWorkspace } from "../workspace/WorkspaceProvider";

/**
 * Re-runs the first-run flow. Onboarding never reappears on its own once
 * finished, so this is the only way back to it — worth having, since the flow
 * doubles as the product's explanation of itself.
 */
export function ReplayIntro(): JSX.Element {
  const router = useRouter();
  const { activeWorkspaceId } = useWorkspace();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  async function replay(): Promise<void> {
    setBusy(true);
    try {
      const headers: Record<string, string> = { "content-type": "application/json" };
      if (activeWorkspaceId) headers[WORKSPACE_HEADER_NAME] = activeWorkspaceId;

      // Clears completion and any saved progress, so the flow starts at the top.
      await fetch("/api/onboarding", { method: "DELETE", headers });
      await fetch("/api/onboarding/events", {
        method: "POST",
        headers,
        body: JSON.stringify({ step: "settings", event: "replayed" })
      }).catch(() => {
        /* telemetry only */
      });

      router.push("/onboarding");
    } catch (error) {
      toast({ variant: "error", message: getErrorMessage(error, "Couldn't restart the intro.") });
      setBusy(false);
    }
  }

  return (
    <Card className="replay-intro" padding="md">
      <div>
        <h2>Intro</h2>
        <p className="muted">Watch the quick Fezy walkthrough again.</p>
      </div>
      <Button
        aria-label="Replay intro"
        className="replay-intro__button"
        loading={busy}
        title="Replay intro"
        variant="secondary"
        onClick={() => void replay()}
      >
        <RotateCcw size={16} />
      </Button>
    </Card>
  );
}
