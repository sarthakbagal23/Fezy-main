"use client";

import { AppleHelloEffect } from "./AppleHelloEffect";
import { OnboardingActions } from "./OnboardingActions";

type IntroStepProps = {
  onContinue: () => void;
  onSkip: () => void;
};

/**
 * The handwriting moment is the one expressive motion in the flow; everything
 * after it is intentionally quiet and task-focused.
 */
export function IntroStep({ onContinue, onSkip }: IntroStepProps): JSX.Element {
  return (
    <section className="ob-hero">
      <p className="ob-hero__eyebrow">Meet Fezy</p>
      <h1 aria-label="Hello from Fezy" className="ob-hero__wordmark"><AppleHelloEffect /></h1>
      <p className="ob-hero__tagline">Your workspace agent. Ready to create, check, and change things with you.</p>

      <div className="ob-hero__actions">
        <OnboardingActions label="Get started" onContinue={onContinue} onSkip={onSkip} />
      </div>
    </section>
  );
}
