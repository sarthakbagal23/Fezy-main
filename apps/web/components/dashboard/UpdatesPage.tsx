"use client";

import { Wrench, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { Finding, FindingSeverity } from "@muse/shared";
import { getErrorMessage, readApiError } from "../../lib/api-error";
import { runTask } from "../../lib/tasks";
import type { BadgeVariant } from "../ui/Badge";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { EmptyDrawer } from "../ui/EmptyDrawer";
import { ErrorCard } from "../ui/ErrorCard";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";
import { useWorkspace } from "../workspace/WorkspaceProvider";
import { NotificationsToggle } from "./NotificationsToggle";

/** How often to refresh, so fixes and new updates show without a reload. */
const POLL_MS = 20000;

type FindingsResponse = {
  findings?: Finding[];
};

const SEVERITY_BADGE: Record<FindingSeverity, BadgeVariant> = {
  critical: "danger",
  warning: "warning",
  info: "default"
};

const SEVERITY_LABEL: Record<FindingSeverity, string> = {
  critical: "Critical",
  warning: "Warning",
  info: "Info"
};

function relativeTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

function withJson(headers: HeadersInit): Headers {
  const merged = new Headers(headers);
  merged.set("content-type", "application/json");
  return merged;
}

export function UpdatesPage(): JSX.Element {
  const { activeWorkspaceId, workspaceHeaders } = useWorkspace();
  const { toast } = useToast();

  const [findings, setFindings] = useState<Finding[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/findings", {
        cache: "no-store",
        headers: workspaceHeaders()
      });

      if (!res.ok) {
        setError(await readApiError(res, "Couldn't load your updates."));
        return;
      }

      const data = (await res.json()) as FindingsResponse;
      setFindings(data.findings ?? []);
      setError(null);
    } catch (e) {
      setError(getErrorMessage(e, "Couldn't load your updates."));
    }
  }, [workspaceHeaders]);

  // Reload when the workspace changes.
  useEffect(() => {
    setFindings(null);
    void load();
  }, [activeWorkspaceId, load]);

  // Poll so fixes and monitor updates appear without a manual refresh.
  useEffect(() => {
    const timer = window.setInterval(() => void load(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  async function fix(finding: Finding): Promise<void> {
    if (!finding.remediation) {
      return;
    }

    setBusyId(finding.id);
    try {
      const result = await runTask(
        finding.remediation.skill,
        finding.remediation.action,
        finding.remediation.params,
        activeWorkspaceId ?? undefined
      );

      if (result.success) {
        // Resolve server-side straight away. Without this the finding is still
        // `open` in the database until the next monitor tick, so the refetch
        // below would resurrect the card we just removed.
        try {
          await fetch("/api/findings", {
            method: "PATCH",
            headers: withJson(workspaceHeaders()),
            body: JSON.stringify({ findingId: finding.id, status: "resolved" })
          });
        } catch {
          // Non-fatal: the next monitor tick reconciles it anyway.
        }

        setFindings((current) => current?.filter((f) => f.id !== finding.id) ?? current);
        toast({ variant: "success", message: `Fixed: ${finding.title}` });
        void load();
      } else {
        toast({ variant: "error", message: result.error ?? "Fix failed." });
      }
    } catch (e) {
      toast({ variant: "error", message: getErrorMessage(e, "Fix failed.") });
    } finally {
      setBusyId(null);
    }
  }

  async function dismiss(finding: Finding): Promise<void> {
    setBusyId(finding.id);
    try {
      const res = await fetch("/api/findings", {
        method: "PATCH",
        headers: withJson(workspaceHeaders()),
        body: JSON.stringify({ findingId: finding.id, status: "dismissed" })
      });

      if (!res.ok) {
        toast({ variant: "error", message: await readApiError(res, "Couldn't dismiss.") });
        return;
      }

      setFindings((current) => current?.filter((f) => f.id !== finding.id) ?? current);
      toast({ message: "Dismissed." });
    } catch (e) {
      toast({ variant: "error", message: getErrorMessage(e) });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="dashboard-grid">
      <header className="page-hero">
        <div className="page-hero__text">
          <h1>Updates</h1>
        </div>
        <NotificationsToggle />
      </header>

      {error ? (
        <ErrorCard message={error} title="Could not load updates" onRetry={() => void load()} />
      ) : null}

      {findings === null ? (
        /* With an error on screen, placeholders would promise content that isn't coming. */
        error ? null : (
          <div className="skeleton-stack">
            <Skeleton height={72} />
            <Skeleton height={72} />
            <Skeleton height={72} />
          </div>
        )
      ) : findings.length === 0 ? (
        <div className="updates-empty">
          <EmptyDrawer className="empty-drawer" />
          <p>You&rsquo;re all caught up</p>
        </div>
      ) : (
        <div className="updates-list">
          {findings.map((finding) => (
            <Card className="update-card" key={finding.id} padding="md">
              <div className="update-card__head">
                <Badge variant={SEVERITY_BADGE[finding.severity]}>
                  {SEVERITY_LABEL[finding.severity]}
                </Badge>
                <span className="update-card__resource">{finding.resource}</span>
                <span className="update-card__time">{relativeTime(finding.firstSeen)}</span>
              </div>

              <h3 className="update-card__title">{finding.title}</h3>
              <p className="update-card__detail">{finding.detail}</p>

              <div className="update-card__actions">
                {finding.remediation ? (
                  <Button
                    loading={busyId === finding.id}
                    size="sm"
                    variant="primary"
                    onClick={() => void fix(finding)}
                  >
                    <Wrench size={14} /> Fix it
                  </Button>
                ) : null}
                <Button
                  disabled={busyId === finding.id}
                  size="sm"
                  variant="ghost"
                  onClick={() => void dismiss(finding)}
                >
                  <X size={14} /> Dismiss
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
