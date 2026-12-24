import type { SkillName } from "@muse/shared";
import { calendarScout } from "./calendar-scout.js";
import { carouselMaker } from "./carousel-maker.js";
import { launchVideo } from "./launch-video.js";
import { codebasePatcher } from "./codebase-patcher.js";
import { databaseGuardian } from "./database-guardian.js";
import { siteLauncher } from "./site-launcher.js";
import { streamClipper } from "./stream-clipper.js";
import { viralReel } from "./viral-reel.js";
import type { Skill } from "./types.js";

const registry: Record<SkillName, Skill> = {
  "database-guardian": databaseGuardian,
  "codebase-patcher": codebasePatcher,
  "site-launcher": siteLauncher,
  "calendar-scout": calendarScout,
  "carousel-maker": carouselMaker,
  "launch-video": launchVideo,
  "viral-reel": viralReel,
  "stream-clipper": streamClipper
};

export function getSkill(name: SkillName): Skill | undefined {
  return registry[name];
}

export function loadSkillRegistry(): Record<SkillName, Skill> {
  return registry;
}

export type { Skill } from "./types.js";
