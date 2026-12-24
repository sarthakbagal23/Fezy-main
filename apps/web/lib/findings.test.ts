import type { MonitorFinding } from "@muse/shared";
import { describe, expect, it } from "vitest";
import {
  meetsSeverityThreshold,
  planReconciliation,
  type ExistingFinding
} from "./findings";

function finding(overrides: Partial<MonitorFinding> = {}): MonitorFinding {
  return {
    checkId: "rls-disabled",
    severity: "critical",
    title: "RLS disabled on `users`",
    detail: "…",
    resource: "public.users",
    ...overrides
  };
}

describe("meetsSeverityThreshold", () => {
  it("includes equal-or-higher severities", () => {
    expect(meetsSeverityThreshold("critical", "critical")).toBe(true);
    expect(meetsSeverityThreshold("warning", "critical")).toBe(false);
    expect(meetsSeverityThreshold("warning", "warning")).toBe(true);
    expect(meetsSeverityThreshold("critical", "info")).toBe(true);
  });
});

describe("planReconciliation", () => {
  it("inserts a brand-new finding and marks it newly-open", () => {
    const { actions, newlyOpen } = planReconciliation([], [finding()], ["rls-disabled"]);
    expect(actions).toEqual([{ type: "insert", finding: finding() }]);
    expect(newlyOpen).toHaveLength(1);
  });

  it("refreshes (updates last_seen) a still-present open finding without re-alerting", () => {
    const existing: ExistingFinding[] = [
      { id: "f1", checkId: "rls-disabled", resource: "public.users", status: "open" }
    ];
    const { actions, newlyOpen } = planReconciliation(existing, [finding()], ["rls-disabled"]);
    expect(actions).toEqual([{ type: "refresh", id: "f1", finding: finding() }]);
    expect(newlyOpen).toHaveLength(0);
  });

  it("resolves an open finding that disappeared, if its check ran", () => {
    const existing: ExistingFinding[] = [
      { id: "f1", checkId: "rls-disabled", resource: "public.users", status: "open" }
    ];
    const { actions } = planReconciliation(existing, [], ["rls-disabled"]);
    expect(actions).toEqual([{ type: "resolve", id: "f1" }]);
  });

  it("does NOT resolve a disappeared finding when its check did not run this tick", () => {
    const existing: ExistingFinding[] = [
      { id: "f1", checkId: "rls-disabled", resource: "public.users", status: "open" }
    ];
    // checkedIds omits "rls-disabled" — e.g. the check threw.
    const { actions } = planReconciliation(existing, [], ["deploy-failed"]);
    expect(actions).toHaveLength(0);
  });

  it("reopens a previously-resolved finding and re-alerts", () => {
    const existing: ExistingFinding[] = [
      { id: "f1", checkId: "rls-disabled", resource: "public.users", status: "resolved" }
    ];
    const { actions, newlyOpen } = planReconciliation(existing, [finding()], ["rls-disabled"]);
    expect(actions).toEqual([{ type: "reopen", id: "f1", finding: finding() }]);
    expect(newlyOpen).toHaveLength(1);
  });

  it("keeps a dismissed finding dismissed and does not re-alert", () => {
    const existing: ExistingFinding[] = [
      { id: "f1", checkId: "rls-disabled", resource: "public.users", status: "dismissed" }
    ];
    const { actions, newlyOpen } = planReconciliation(existing, [finding()], ["rls-disabled"]);
    expect(actions).toEqual([{ type: "refresh", id: "f1", finding: finding() }]);
    expect(newlyOpen).toHaveLength(0);
  });

  it("deduplicates the same finding reported twice in one snapshot", () => {
    const { actions } = planReconciliation([], [finding(), finding()], ["rls-disabled"]);
    expect(actions).toHaveLength(1);
    expect(actions[0].type).toBe("insert");
  });
});
