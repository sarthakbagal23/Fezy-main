import type { MonitorFinding, SkillName, WorkspaceConnections } from "@muse/shared";

export type { MonitorFinding as Finding };

/**
 * A Guardian check. Pluggable and self-contained, mirroring the skill pattern:
 * each check receives the workspace's connections and returns the findings it
 * currently observes. Adding a new check is a matter of implementing this
 * interface and registering it in `index.ts` — the monitor runner never
 * changes.
 *
 * `run` must resolve (return `[]`) rather than throw when the relevant provider
 * simply isn't connected, so a missing integration is "nothing to report", not
 * an error that suppresses reconciliation.
 */
/** A site Muse built and deployed, which Guardian should watch. */
export type MonitoredSite = {
  title: string;
  repo: string;
  siteUrl: string;
};

/**
 * Workspace facts a check may need beyond the raw connections.
 *
 * Sites live here rather than in `WorkspaceConnections` because a Muse-built
 * site is not a connection: it's created *by* the product, in its own Vercel
 * project that the workspace's Vercel connection knows nothing about. Optional
 * second parameter, so a check that only cares about connections keeps its
 * one-argument signature.
 */
export type CheckContext = {
  sites?: MonitoredSite[];
};

export interface Check {
  /** Stable identifier, e.g. "rls-disabled". Part of a finding's identity. */
  id: string;
  /** Which skill can remediate findings from this check. */
  skill: SkillName;
  /** Default severity for findings this check produces. */
  severity: MonitorFinding["severity"];
  run(connections: WorkspaceConnections, context?: CheckContext): Promise<MonitorFinding[]>;
}
