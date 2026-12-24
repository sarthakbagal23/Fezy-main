import type { MonitorFinding } from "@muse/shared";
import { codebasePatcher } from "../skills/codebase-patcher.js";
import type { Check } from "./types.js";

const REQUEST_TIMEOUT_MS = 10000;

type DeployStatus = {
  available?: boolean;
  status?: string;
  url?: string;
};

/**
 * Pings the live deployment and flags it if the site isn't serving.
 *
 * Only runs when the latest deployment is READY — a failed build is already
 * covered by `deploy-failed`, and reporting both would double-alert for one
 * problem.
 */
export const siteDownCheck: Check = {
  id: "site-down",
  skill: "codebase-patcher",
  severity: "critical",

  async run(connections): Promise<MonitorFinding[]> {
    const vercel = connections.vercel;

    if (!vercel?.token || !vercel.projectId) {
      return [];
    }

    const result = await codebasePatcher.execute("get_deploy_status", {}, {
      vercelToken: vercel.token,
      vercelProjectId: vercel.projectId,
      vercelTeamId: vercel.teamId
    });

    if (!result.success || !result.data) {
      return [];
    }

    const data = result.data as DeployStatus;

    if (data.available === false || !data.url) {
      return [];
    }

    // A non-READY deployment is deploy-failed's job, not ours.
    if (typeof data.status === "string" && data.status.toUpperCase() !== "READY") {
      return [];
    }

    const target = data.url.startsWith("http") ? data.url : `https://${data.url}`;

    // The project id is the stable identity here — the deployment URL changes
    // every deploy, which would make findings churn instead of reconcile.
    const base = {
      checkId: "site-down",
      severity: "critical" as const,
      resource: vercel.projectId,
      remediation: {
        skill: "codebase-patcher" as const,
        action: "trigger_redeploy",
        params: {}
      }
    };

    try {
      const response = await fetch(target, {
        redirect: "follow",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      });

      if (response.ok || (response.status >= 300 && response.status < 400)) {
        return [];
      }

      return [
        {
          ...base,
          title: `Site is returning HTTP ${response.status}`,
          detail:
            `${target} responded with HTTP ${response.status}. The latest deployment built ` +
            `successfully, so this is a runtime error rather than a build failure.`
        }
      ];
    } catch (error) {
      const reason = error instanceof Error ? error.message : "the request failed";
      return [
        {
          ...base,
          title: "Site is unreachable",
          detail: `Could not reach ${target} (${reason}). Production may be down.`
        }
      ];
    }
  }
};
