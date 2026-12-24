import type { TaskResult } from "@muse/shared";
import { runMotion } from "./launch-video.js";
import type { Skill } from "./types.js";

/**
 * Viral AI Animated Reel — trendy, made-to-be-watched story reels.
 * Uses the same pipeline as Launch Video, locked to the lore template.
 * Every output uses the main town look (lit 3D blocky town); the five
 * alternate looks (stickman, collage, pixel, chalk, riso) are opt-in only.
 */
export const viralReel: Skill = {
  name: "viral-reel",
  actions: ["draft_brief", "create_video", "edit_video"],

  async execute(action, params, credentials): Promise<TaskResult> {
    return runMotion("viral-reel", action, params, credentials, "lore");
  }
};
