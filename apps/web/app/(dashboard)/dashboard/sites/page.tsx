import type { Metadata } from "next";
import { SitesPage } from "../../../../components/dashboard/SitesPage";

export const metadata: Metadata = {
  title: "Sites — Fezy"
};

export default function DashboardSitesPage(): JSX.Element {
  return <SitesPage />;
}
