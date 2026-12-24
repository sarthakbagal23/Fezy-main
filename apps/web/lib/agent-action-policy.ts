import type { IntentResult } from "@muse/shared";
import { getSkillById } from "./skills";

/** True when the resolved action permanently changes or removes data. */
export function isDestructive(intent: IntentResult): boolean {
  return Boolean(
    getSkillById(intent.skill)?.actionMeta?.find((action) => action.name === intent.action)
      ?.destructive
  );
}

/**
 * Content generation is reversible and the request is itself the user's go-ahead.
 * Other chat actions retain the existing explicit-approval interaction, unless
 * they originate from a purpose-built suggestion control.
 */
export function requiresApproval(intent: IntentResult): boolean {
  if (isDestructive(intent)) return true;

  // A preview only draws the site in the chat. Putting it online still asks.
  if (intent.skill === "site-launcher") {
    return intent.action !== "preview_site" && intent.action !== "edit_site";
  }

  return (
    intent.skill !== "carousel-maker" &&
    intent.skill !== "launch-video" &&
    intent.skill !== "viral-reel" &&
    intent.skill !== "stream-clipper"
  );
}
