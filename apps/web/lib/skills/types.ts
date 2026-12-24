import type { SkillActionMeta, SkillMetadata } from "@muse/shared";
import type { LucideIcon } from "lucide-react";

export type SkillDefinition = SkillMetadata & {
  icon: LucideIcon;
  actionMeta?: SkillActionMeta[];  // rich metadata for intent router prompt
  examples?: string[];             // natural language examples
  /** Optional richer UI for this skill, linked from its command page. */
  visualView?: { href: string; label: string };
};

export function getSkillPath(skillId: string): string {
  return `/dashboard/skills/${skillId}`;
}

export function isSkillRunnable(skill: SkillDefinition): boolean {
  return skill.status !== "coming-soon";
}

export function getActionCount(skill: SkillDefinition): number {
  return skill.actions.length;
}
