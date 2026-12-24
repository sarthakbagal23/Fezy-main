import type { MonitorFinding } from "@muse/shared";
import { codebasePatcher } from "../skills/codebase-patcher.js";
import type { Check } from "./types.js";

type TreeEntry = { path: string; type: string };

/** `.env`, `.env.local`, `.env.production` … but not `.env.example`. */
const ENV_FILE = /^\.env(\..+)?$/;
const SAFE_SUFFIX = /\.(example|sample|template)$/i;

/**
 * Flags environment files committed to the repository — the most common way a
 * production secret ends up public.
 *
 * No auto-remediation: deleting the file doesn't purge it from git history, and
 * the real fix (rotate the leaked keys, rewrite history) needs a human.
 */
export const committedEnvFileCheck: Check = {
  id: "committed-env-file",
  skill: "codebase-patcher",
  severity: "critical",

  async run(connections): Promise<MonitorFinding[]> {
    const github = connections.github;

    if (!github?.accessToken || !github.selectedRepos?.length) {
      return [];
    }

    const result = await codebasePatcher.execute("get_file_tree", {}, {
      accessToken: github.accessToken,
      selectedRepos: github.selectedRepos
    });

    if (!result.success || !result.data) {
      return [];
    }

    const tree = (result.data as { tree?: TreeEntry[] }).tree ?? [];

    return tree
      .filter(
        (entry) =>
          entry.type === "blob" && ENV_FILE.test(entry.path) && !SAFE_SUFFIX.test(entry.path)
      )
      .map((entry) => ({
        checkId: "committed-env-file",
        severity: "critical" as const,
        title: `\`${entry.path}\` is committed to the repository`,
        detail:
          `${entry.path} is tracked in git. Anyone with repository access can read it, and if ` +
          `the repo is ever made public the secrets leak. Rotate any keys it contains, then ` +
          `remove the file and add it to .gitignore.`,
        resource: entry.path
        // No remediation — deleting the file leaves it in git history.
      }));
  }
};
