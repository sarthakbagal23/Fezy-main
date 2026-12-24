import type { MonitorFinding } from "@muse/shared";
import { codebasePatcher } from "../skills/codebase-patcher.js";
import type { Check } from "./types.js";

/** Vercel deployment states that mean the last deploy did not go live. */
const FAILED_STATES = new Set(["ERROR", "CANCELED"]);

/**
 * Flags a broken production deployment. Reuses the codebase-patcher
 * `get_deploy_status` action (which no longer requires GitHub) and remediates
 * via `trigger_redeploy`.
 */
export const deployFailedCheck: Check = {
  id: "deploy-failed",
  skill: "codebase-patcher",
  severity: "critical",

  async run(connections): Promise<MonitorFinding[]> {
    const vercel = connections.vercel;

    if (!vercel?.token || !vercel.projectId) {
      return [];
    }

    const result = await codebasePatcher.execute("get_deploy_status", {}, {
      vercelToken: vercel.token,
      vercelProjectId: vercel.projectId
    });

    if (!result.success || !result.data) {
      return [];
    }

    const data = result.data as { available?: boolean; status?: string; url?: string };

    if (data.available === false || typeof data.status !== "string") {
      return [];
    }

    if (!FAILED_STATES.has(data.status.toUpperCase())) {
      return [];
    }

    return [
      {
        checkId: "deploy-failed",
        severity: "critical",
        title: "Latest production deployment failed",
        detail:
          `Your most recent Vercel deployment finished in state "${data.status}". ` +
          `Production may be serving a stale build or an error page.`,
        resource: vercel.projectId,
        remediation: {
          skill: "codebase-patcher",
          action: "trigger_redeploy",
          params: {}
        }
      }
    ];
  }
};
