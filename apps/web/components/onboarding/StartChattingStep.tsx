"use client";

import { PhoneMockup } from "../../app/(marketing)/components/PhoneMockup";
import { OnboardingActions } from "./OnboardingActions";

type StartChattingStepProps = { onStart: () => void; onSkip: () => void };

/** The last onboarding screen reuses the landing phone as a quiet, static handoff. */
export function StartChattingStep({ onStart, onSkip }: StartChattingStepProps): JSX.Element {
  return (
    <section className="ob-chat-ready">
      <div className="ob-chat-ready__phone">
        <PhoneMockup snapshot="ready" />
      </div>
      <OnboardingActions label="Start chatting" onContinue={onStart} onSkip={onSkip} />
    </section>
  );
}
