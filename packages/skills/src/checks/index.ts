import { committedEnvFileCheck } from "./committed-env-file.js";
import { deployFailedCheck } from "./deploy-failed.js";
import { museSiteDownCheck } from "./muse-site-down.js";
import { permissiveRlsPolicyCheck } from "./permissive-rls-policy.js";
import { rlsDisabledCheck } from "./rls-disabled.js";
import { rlsEnabledNoPolicyCheck } from "./rls-enabled-no-policy.js";
import { siteDownCheck } from "./site-down.js";
import type { Check } from "./types.js";

/**
 * Registered Guardian checks. Add a new check module here and the monitor picks
 * it up automatically. Designed so a future `exposed-secret` check (scanning
 * the client bundle / committed files for key patterns) drops in with no change
 * to the runner.
 */
const CHECKS: Check[] = [
  // Security
  rlsDisabledCheck,
  permissiveRlsPolicyCheck,
  rlsEnabledNoPolicyCheck,
  committedEnvFileCheck,
  // Availability
  deployFailedCheck,
  siteDownCheck,
  museSiteDownCheck
];

export function loadChecks(): Check[] {
  return CHECKS;
}

export type { Check, CheckContext, MonitoredSite } from "./types.js";
export type { Finding } from "./types.js";
