import type { Metadata } from "next";
import { DashboardHome } from "../../../components/dashboard/DashboardHome";

export const metadata: Metadata = {
  title: "Overview — Fezy"
};

export default function DashboardPage(): JSX.Element {
  return <DashboardHome />;
}
