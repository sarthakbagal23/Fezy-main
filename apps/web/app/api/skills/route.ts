import type { SkillMetadata } from "@muse/shared";
import { NextResponse } from "next/server";
import { getAllCatalogSkills, getInstalledSkills } from "../../../lib/skills";

export async function GET(): Promise<NextResponse> {
  const toMetadata = (skill: { id: string; name: string; description: string; permissions: string[]; actions: string[]; status: SkillMetadata["status"]; category: SkillMetadata["category"] }): SkillMetadata => ({
    id: skill.id,
    name: skill.name,
    description: skill.description,
    permissions: skill.permissions,
    actions: skill.actions,
    status: skill.status,
    category: skill.category
  });

  return NextResponse.json({
    installed: getInstalledSkills().map(toMetadata),
    catalog: getAllCatalogSkills().map(toMetadata)
  });
}
