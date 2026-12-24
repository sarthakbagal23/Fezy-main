import type {
  Finding,
  FindingRemediation,
  FindingSeverity,
  FindingStatus,
  MonitorFinding
} from "@muse/shared";

export type FindingRow = {
  id: string;
  workspace_id: string;
  check_id: string;
  severity: FindingSeverity;
  title: string;
  detail: string;
  resource: string;
  remediation: FindingRemediation | null;
  status: FindingStatus;
  first_seen: string;
  last_seen: string;
  resolved_at: string | null;
};

export function mapFindingRow(row: FindingRow): Finding {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    checkId: row.check_id,
    severity: row.severity,
    title: row.title,
    detail: row.detail,
    resource: row.resource,
    remediation: row.remediation ?? undefined,
    status: row.status,
    firstSeen: row.first_seen,
    lastSeen: row.last_seen,
    resolvedAt: row.resolved_at ?? undefined
  };
}

/** Severity ranking, highest first — used for sorting and threshold checks. */
export const SEVERITY_RANK: Record<FindingSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2
};

/** True if `severity` is at or above the workspace's notification `threshold`. */
export function meetsSeverityThreshold(
  severity: FindingSeverity,
  threshold: FindingSeverity
): boolean {
  return SEVERITY_RANK[severity] <= SEVERITY_RANK[threshold];
}

// ── Reconciliation ───────────────────────────────────────────────────────────

/** Minimal shape of an existing finding row needed to reconcile. */
export type ExistingFinding = {
  id: string;
  checkId: string;
  resource: string;
  status: FindingStatus;
};

export type ReconcileAction =
  | { type: "insert"; finding: MonitorFinding }
  | { type: "refresh"; id: string; finding: MonitorFinding }
  | { type: "reopen"; id: string; finding: MonitorFinding }
  | { type: "resolve"; id: string };

export type ReconcilePlan = {
  actions: ReconcileAction[];
  /** Findings that transitioned into `open` this tick — candidates to notify. */
  newlyOpen: MonitorFinding[];
};

function identity(checkId: string, resource: string): string {
  return `${checkId}::${resource}`;
}

/**
 * Pure reconciliation: given the existing findings, the full snapshot the
 * monitor just reported, and which checks actually ran, decide what to insert,
 * refresh, reopen, and resolve.
 *
 * Rules:
 *   - reported & unknown          → insert (open, notify)
 *   - reported & currently open   → refresh last_seen/fields
 *   - reported & dismissed        → refresh only; stays dismissed (no re-alert)
 *   - reported & resolved         → reopen (notify)
 *   - open, gone, check ran       → resolve
 *   - open, gone, check DIDN'T run → left untouched (transient error safety)
 */
export function planReconciliation(
  existing: ExistingFinding[],
  reported: MonitorFinding[],
  checkedIds: string[]
): ReconcilePlan {
  const existingByKey = new Map<string, ExistingFinding>();
  for (const row of existing) {
    existingByKey.set(identity(row.checkId, row.resource), row);
  }

  const checked = new Set(checkedIds);
  const reportedKeys = new Set<string>();
  const actions: ReconcileAction[] = [];
  const newlyOpen: MonitorFinding[] = [];

  for (const finding of reported) {
    const key = identity(finding.checkId, finding.resource);

    // Dedupe within a single snapshot: a check that reports the same
    // (checkId, resource) twice should yield one finding, not two.
    if (reportedKeys.has(key)) {
      continue;
    }
    reportedKeys.add(key);

    const match = existingByKey.get(key);

    if (!match) {
      actions.push({ type: "insert", finding });
      newlyOpen.push(finding);
    } else if (match.status === "dismissed") {
      actions.push({ type: "refresh", id: match.id, finding });
    } else if (match.status === "resolved") {
      actions.push({ type: "reopen", id: match.id, finding });
      newlyOpen.push(finding);
    } else {
      actions.push({ type: "refresh", id: match.id, finding });
    }
  }

  for (const row of existing) {
    const key = identity(row.checkId, row.resource);
    if (row.status === "open" && checked.has(row.checkId) && !reportedKeys.has(key)) {
      actions.push({ type: "resolve", id: row.id });
    }
  }

  return { actions, newlyOpen };
}
