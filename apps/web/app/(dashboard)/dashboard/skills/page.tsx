import type { Metadata } from "next";
import { SkillsCatalogPage } from "../../../../components/skills/SkillsCatalogPage";

export const metadata: Metadata = {
  title: "Skills — Fezy"
};

export default function SkillsPage(): JSX.Element {
  return <SkillsCatalogPage />;
}
