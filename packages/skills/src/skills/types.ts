import type { SkillName, TaskResult } from "@muse/shared";

export interface Skill {
  name: SkillName;
  actions: string[];
  execute(
    action: string,
    params: Record<string, unknown>,
    credentials: unknown
  ): Promise<TaskResult>;
}
