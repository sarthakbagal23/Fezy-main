import { Suspense } from "react";
import type { Metadata } from "next";
import { SettingsPanel } from "../../../../components/dashboard/SettingsPanel";

export const metadata: Metadata = {
  title: "Settings — Fezy"
};

export default function SettingsPage(): JSX.Element {
  // Suspense is required because SettingsPanel uses useSearchParams()
  return (
    <Suspense>
      <SettingsPanel />
    </Suspense>
  );
}
