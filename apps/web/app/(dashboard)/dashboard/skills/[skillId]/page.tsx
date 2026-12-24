import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComingSoonSkillView } from "../../../../../components/skills/ComingSoonSkillView";
import { SkillCommandsPage } from "../../../../../components/skills/SkillCommandsPage";
import { getSkillById } from "../../../../../lib/skills";

type SkillRouteProps = {
  params: Promise<{
    skillId: string;
  }>;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: SkillRouteProps): Promise<Metadata> {
  const { skillId } = await params;
  const skill = getSkillById(skillId);

  if (!skill) {
    return { title: "Skill — Fezy" };
  }

  return { title: `${skill.name} — Fezy` };
}

export default async function SkillDetailPage({ params }: SkillRouteProps): Promise<JSX.Element> {
  const { skillId } = await params;
  const skill = getSkillById(skillId);

  if (!skill) {
    notFound();
  }

  // A skill's page is its command reference; unreleased skills have none.
  if (skill.status === "coming-soon" || !skill.actionMeta?.length) {
    return <ComingSoonSkillView skill={skill} />;
  }

  return <SkillCommandsPage skill={skill} />;
}
