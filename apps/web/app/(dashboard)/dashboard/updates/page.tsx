import type { Metadata } from "next";
import { UpdatesPage } from "../../../../components/dashboard/UpdatesPage";

export const metadata: Metadata = {
  title: "Updates — Fezy"
};

export default function DashboardUpdatesPage(): JSX.Element {
  return <UpdatesPage />;
}
