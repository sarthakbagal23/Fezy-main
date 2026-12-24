"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useRef } from "react";
import { SupabaseConnectionPanel } from "../connections/SupabaseConnectionPanel";
import { VercelConnectionPanel } from "../connections/VercelConnectionPanel";
import { GitHubConnectionPanel } from "../github/GitHubConnectionPanel";
import { OnboardingActions } from "./OnboardingActions";

type ConnectStepProps = {
  workspaceId: string | null;
  onConnectOpened: (provider: string) => void;
  onFinish: () => void;
  onSkip: () => void;
};

/** Cards in the fan, back to front — the centre one sits on top. */
const FAN_CARDS = [
  { src: "/github.png", alt: "GitHub", position: "left" },
  { src: "/vercel.png", alt: "Vercel", position: "right" },
  { src: "/supabase.png", alt: "Supabase", position: "centre" }
] as const;

/**
 * Connections are optional setup. They make specific capabilities available,
 * but nobody needs to finish every integration before starting a conversation.
 */
export function ConnectStep({
  workspaceId,
  onConnectOpened,
  onFinish,
  onSkip
}: ConnectStepProps): JSX.Element {
  const searchParams = useSearchParams();
  const seen = useRef<Set<string>>(new Set());

  // A provider callback returns to this step with its own params; passing them
  // through is what opens the repo/project picker instead of stranding the user
  // on a connected-but-unconfigured panel.
  const openRepoSelection = searchParams.get("github") === "connected";
  const openProjectSelection =
    searchParams.get("supabase") === "connected" || searchParams.get("vercel") === "connected";

  function engaged(provider: string): void {
    if (seen.current.has(provider)) return;
    seen.current.add(provider);
    onConnectOpened(provider);
  }

  return (
    <div className="ob-connect">
      {/* The three logos fan out of a stack and then bob, gently, forever. */}
      <div className="ob-stage" aria-hidden="true">
        <div className="ob-fan">
          {FAN_CARDS.map((card, index) => (
            <div
              className={`ob-fan__slot ob-fan__slot--${card.position}`}
              key={card.alt}
              style={{ animationDelay: `${180 + index * 110}ms` }}
            >
              {/* Nested so the fan-out and the bob loop can each own a
                  transform without fighting over the same property. */}
              <div className="ob-fan__card">
                <Image src={card.src} alt="" width={64} height={64} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="ob-connect__head">
        <h1>Connect your tools</h1>
        <p className="muted">
          Add the tools you want Fezy to use. You can connect more anytime in Settings.
        </p>
      </div>

      <div onClickCapture={() => engaged("github")}>
        <GitHubConnectionPanel
          openRepoSelection={openRepoSelection}
          workspaceId={workspaceId}
        />
      </div>
      <div onClickCapture={() => engaged("vercel")}>
        <VercelConnectionPanel
          openProjectSelection={openProjectSelection}
          workspaceId={workspaceId}
        />
      </div>
      <div onClickCapture={() => engaged("supabase")}>
        <SupabaseConnectionPanel
          openProjectSelection={openProjectSelection}
          workspaceId={workspaceId}
        />
      </div>

      <OnboardingActions label="Continue" onContinue={onFinish} onSkip={onSkip} />
    </div>
  );
}
