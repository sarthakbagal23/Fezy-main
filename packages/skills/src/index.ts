/**
 * @muse/skills — the executable capabilities of Muse, shared by every runtime.
 *
 * The backend executes these inline (tasks + the Guardian cron); the parked
 * local agent (`apps/agent`) uses the exact same implementations, so a future
 * local-machine skill can revive it without divergence.
 */

export { getSkill, loadSkillRegistry } from "./skills/index.js";
export type { Skill } from "./skills/types.js";
export { listRestTables, validateTableName } from "./skills/database-guardian.js";
export type { SupabaseCredentials } from "./skills/database-guardian.js";

export { suggestTasks } from "./skills/calendar-scout.js";
export type { Capabilities as ScoutCapabilities } from "./skills/calendar-scout.js";

export { parseCarousel } from "./skills/carousel-content.js";
export { parseMotionPackage } from "./skills/motion-content.js";
export { imageInfo } from "./skills/page-extract.js";
export { SITE_CSS, SITE_JS, SITE_VERSION } from "./generated/site-assets.js";
export { safeFetch, SafeFetchError } from "./safe-fetch.js";

export { loadChecks } from "./checks/index.js";
export type { Check, CheckContext, MonitoredSite } from "./checks/types.js";

export { resolveSkillCredentials } from "./credentials.js";
