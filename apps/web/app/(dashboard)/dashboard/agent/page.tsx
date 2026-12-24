import type { Metadata } from "next";
import { Suspense } from "react";
import { AgentChatPage } from "../../../../components/dashboard/AgentChatPage";

export const metadata: Metadata = {
  title: "Agent — Fezy"
};

export default function AgentPage(): JSX.Element {
  // AgentChatPage reads ?prompt= via useSearchParams, which requires a
  // Suspense boundary.
  return (
    <Suspense fallback={null}>
      <AgentChatPage />
    </Suspense>
  );
}
