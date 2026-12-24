"use client";

import { ArrowRight } from "lucide-react";
import { Button } from "../ui/Button";

type OnboardingActionsProps = {
  /** What the primary button says, e.g. "Continue". */
  label: string;
  onContinue: () => void;
  onSkip: () => void;
};

/** The one pair of buttons every onboarding step ends with, always in the same place. */
export function OnboardingActions({ label, onContinue, onSkip }: OnboardingActionsProps): JSX.Element {
  return (
    <div className="ob-actions">
      <Button variant="secondary" onClick={onSkip}>
        Skip for now
      </Button>
      <Button onClick={onContinue}>
        {label} <ArrowRight size={15} />
      </Button>
    </div>
  );
}
