import type { Metadata } from "next";
import { Suspense } from "react";
import { OnboardingWizard } from "../../components/onboarding/OnboardingWizard";
import { WorkspaceProvider } from "../../components/workspace/WorkspaceProvider";

export const metadata: Metadata = {
  title: "Set up Fezy"
};

// Auth is enforced by middleware (/onboarding → login with ?next).
export default function OnboardingPage(): JSX.Element {
  return (
    <WorkspaceProvider>
      {/* The flow reads the provider callback's query params (?github=connected
          &c.) to resume on the connect step, and useSearchParams opts a
          prerendered route into client rendering unless it sits in a boundary. */}
      <Suspense fallback={<main className="onboarding" />}>
        <OnboardingWizard />
      </Suspense>
    </WorkspaceProvider>
  );
}
