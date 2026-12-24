"use client";

import { Check } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useWorkspace } from "../workspace/WorkspaceProvider";
import { ConnectStep } from "./ConnectStep";
import { IntroStep } from "./IntroStep";
import { StartChattingStep } from "./StartChattingStep";
import { STEP_IDS, useOnboarding, type StepId } from "./useOnboarding";

const STEP_LABELS: Record<StepId, string> = {
  intro: "Welcome",
  connect: "Connect",
  chat: "Chat"
};

/** A deliberately short first-run flow: welcome, connections, then real use. */
export function OnboardingWizard(): JSX.Element {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activeWorkspaceId } = useWorkspace();
  const { save, track, trackOnce, complete, restored, resumeStep } = useOnboarding(activeWorkspaceId);
  const [step, setStep] = useState<StepId>("intro");
  const resumed = useRef(false);

  const returnedFromProvider =
    searchParams.get("github") === "connected" ||
    searchParams.get("supabase") === "connected" ||
    searchParams.get("vercel") === "connected";

  useEffect(() => {
    if (!restored || resumed.current) return;
    resumed.current = true;
    if (returnedFromProvider) {
      setStep("connect");
      return;
    }
    if (resumeStep === "connect" || resumeStep === "chat") setStep(resumeStep);
  }, [restored, resumeStep, returnedFromProvider]);

  useEffect(() => {
    trackOnce("started", "flow", "started");
  }, [trackOnce]);

  useEffect(() => {
    trackOnce(`view:${step}`, step, "step_viewed");
  }, [step, trackOnce]);

  const goto = useCallback((next: StepId): void => {
    setStep(next);
    save({ step: next });
  }, [save]);

  const leave = useCallback(async (): Promise<void> => {
    await complete();
    router.push("/dashboard/agent");
    router.refresh();
  }, [complete, router]);

  const skip = useCallback(async (from: StepId): Promise<void> => {
    track(from, "skipped");
    await leave();
  }, [leave, track]);

  const index = STEP_IDS.indexOf(step);

  return (
    <main className="onboarding">
      <div className="ob-aurora" aria-hidden="true">
        <span className="ob-aurora__blob ob-aurora__blob--1" />
        <span className="ob-aurora__blob ob-aurora__blob--2" />
        <span className="ob-aurora__blob ob-aurora__blob--3" />
      </div>

      <div className="onboarding__inner">
        {step !== "intro" ? (
          <ol className="onboarding__steps">
            {STEP_IDS.filter((id) => id !== "intro").map((id) => {
              const i = STEP_IDS.indexOf(id);
              return (
                <li key={id} className={`onboarding__step${i === index ? " is-active" : ""}${i < index ? " is-done" : ""}`}>
                  <span className="onboarding__step-dot">{i < index ? <Check size={12} /> : i}</span>
                  {STEP_LABELS[id]}
                </li>
              );
            })}
          </ol>
        ) : null}

        {step === "intro" ? <IntroStep onContinue={() => goto("connect")} onSkip={() => void skip(step)} /> : null}
        {step === "connect" ? (
          <ConnectStep
            workspaceId={activeWorkspaceId}
            onConnectOpened={(provider) => track("connect", "connect_opened", { provider })}
            onFinish={() => {
              track("connect", "step_completed");
              goto("chat");
            }}
            onSkip={() => void skip(step)}
          />
        ) : null}
        {step === "chat" ? (
          <StartChattingStep onStart={() => {
            track("chat", "completed");
            void leave();
          }} onSkip={() => void skip(step)} />
        ) : null}
      </div>
    </main>
  );
}
