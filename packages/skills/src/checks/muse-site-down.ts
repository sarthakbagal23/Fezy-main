import type { MonitorFinding } from "@muse/shared";
import type { Check, CheckContext } from "./types.js";

const REQUEST_TIMEOUT_MS = 10000;

/**
 * Pings every site Muse built and flags any that stops serving.
 *
 * Distinct from `site-down`, which watches the workspace's *connected* Vercel
 * project. A Site-Launcher deploy creates its own project, so without this
 * check the site a user watches go live during onboarding would be the one
 * thing Guardian wasn't watching.
 *
 * No remediation is attached on purpose: `trigger_redeploy` acts on the
 * connected Vercel project, so offering a one-tap "fix" here would redeploy
 * something else entirely.
 */
export const museSiteDownCheck: Check = {
  id: "muse-site-down",
  skill: "site-launcher",
  severity: "critical",

  async run(_connections, context?: CheckContext): Promise<MonitorFinding[]> {
    const sites = (context?.sites ?? []).filter((site) => site.siteUrl);

    if (sites.length === 0) {
      return [];
    }

    const results = await Promise.all(
      sites.map(async (site): Promise<MonitorFinding | null> => {
        // The repo is the stable identity — a site's URL can change on redeploy,
        // which would make findings churn instead of reconcile.
        const base = {
          checkId: "muse-site-down",
          severity: "critical" as const,
          resource: site.repo
        };

        try {
          const response = await fetch(site.siteUrl, {
            redirect: "follow",
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
          });

          if (response.ok || (response.status >= 300 && response.status < 400)) {
            return null;
          }

          return {
            ...base,
            title: `${site.title} is returning HTTP ${response.status}`,
            detail: `${site.siteUrl} responded with HTTP ${response.status}.`
          };
        } catch (error) {
          const reason = error instanceof Error ? error.message : "the request failed";
          return {
            ...base,
            title: `${site.title} is unreachable`,
            detail: `Could not reach ${site.siteUrl} (${reason}).`
          };
        }
      })
    );

    return results.filter((finding): finding is MonitorFinding => finding !== null);
  }
};
