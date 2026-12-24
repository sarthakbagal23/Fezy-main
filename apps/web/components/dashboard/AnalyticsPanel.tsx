"use client";

import { WORKSPACE_HEADER_NAME } from "@muse/shared";
import { BarChart3, ExternalLink, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Doodle } from "../ui/Doodle";
import { Skeleton } from "../ui/Skeleton";
import { useWorkspace } from "../workspace/WorkspaceProvider";

type Breakdown = { label: string; pageviews: number; visitors: number };
type TrendPoint = { date: string; pageviews: number; visitors: number };

type Analytics = {
  connected: boolean;
  enabled?: boolean;
  dashboardUrl?: string;
  detail?: string;
  allTime?: { pageviews: number; visitors: number };
  since?: string;
  until?: string;
  trend?: TrendPoint[];
  topPages?: Breakdown[];
  topReferrers?: Breakdown[];
  topCountries?: Breakdown[];
};

function compact(value: number): string {
  if (value < 1000) return String(value);
  if (value < 1_000_000) return `${(value / 1000).toFixed(value < 10_000 ? 1 : 0)}k`;
  return `${(value / 1_000_000).toFixed(1)}m`;
}

/** Bars scaled to the busiest day, so a quiet week still reads as a shape. */
function Sparkline({ trend }: { trend: TrendPoint[] }): JSX.Element | null {
  if (trend.length === 0) return null;

  const peak = Math.max(...trend.map((p) => p.pageviews), 1);

  return (
    <div className="an-spark" role="img" aria-label={`Page views over ${trend.length} days`}>
      {trend.map((point) => (
        <span
          className="an-spark__bar"
          key={point.date}
          style={{ height: `${Math.max(3, (point.pageviews / peak) * 100)}%` }}
          title={`${new Date(point.date).toLocaleDateString()} — ${point.pageviews} views`}
        />
      ))}
    </div>
  );
}

function BreakdownList({
  title,
  rows
}: {
  title: string;
  rows: Breakdown[];
}): JSX.Element | null {
  if (rows.length === 0) return null;

  const peak = Math.max(...rows.map((r) => r.visitors), 1);

  return (
    <div className="an-list">
      <h3 className="an-list__title">{title}</h3>
      <ul>
        {rows.map((row) => (
          <li key={row.label}>
            {/* The bar is the row's background, so the label stays readable. */}
            <span
              className="an-list__fill"
              style={{ width: `${(row.visitors / peak) * 100}%` }}
              aria-hidden="true"
            />
            <span className="an-list__label">{row.label}</span>
            <span className="an-list__value">{compact(row.visitors)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Vercel Web Analytics for the connected project.
 *
 * Shows only what the API returns — visitors and page views, plus breakdowns.
 * Bounce rate and a live "active now" count appear on Vercel's own dashboard
 * but aren't in the public API, so they're deliberately absent rather than
 * approximated from numbers that don't mean that.
 */
export function AnalyticsPanel(): JSX.Element | null {
  const { activeWorkspaceId } = useWorkspace();
  const [data, setData] = useState<Analytics | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const headers: Record<string, string> = {};
    if (activeWorkspaceId) headers[WORKSPACE_HEADER_NAME] = activeWorkspaceId;

    setBusy(true);
    try {
      const res = await fetch("/api/analytics", { cache: "no-store", headers });
      setData(res.ok ? ((await res.json()) as Analytics) : { connected: false });
    } catch {
      setData({ connected: false });
    } finally {
      setBusy(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    setData(null);
    void load();
  }, [load]);

  if (data === null) {
    return <Skeleton height={150} />;
  }

  // No Vercel connection — the settings page is where that gets fixed, and a
  // dead analytics card here would just be noise.
  if (!data.connected) {
    return null;
  }

  if (!data.enabled) {
    return (
      <Card padding="md">
        <div className="section-heading">
          <BarChart3 size={18} />
          <h2>Analytics</h2>
        </div>
        <div className="panel-empty panel-empty--left">
          <Doodle size={62} variant="sit" />
          <p>
            Web Analytics isn&rsquo;t reporting for this project yet. Turn it on in Vercel —
            then redeploy and visit the live site once. Fezy will show traffic here after Vercel
            receives that first page view.
          </p>
          {data.detail ? (
            <p className="chat-result__note" role="status">
              Vercel says: {data.detail}
            </p>
          ) : null}
        </div>
        <div className="button-row">
          <a
            className="ui-btn ui-btn--primary ui-btn--sm"
            href={data.dashboardUrl}
            rel="noreferrer"
            target="_blank"
          >
            <ExternalLink size={14} /> Enable on Vercel
          </a>
          <Button loading={busy} size="sm" variant="ghost" onClick={() => void load()}>
            <RefreshCw size={14} /> Recheck
          </Button>
        </div>
      </Card>
    );
  }

  const windowDays = data.trend?.length ?? 0;
  const windowViews = (data.trend ?? []).reduce((sum, p) => sum + p.pageviews, 0);
  const perVisitor =
    data.allTime && data.allTime.visitors > 0
      ? (data.allTime.pageviews / data.allTime.visitors).toFixed(1)
      : "—";

  return (
    <Card padding="md">
      <div className="section-heading">
        <BarChart3 size={18} />
        <h2>Analytics</h2>
        <a
          className="an-link"
          href={data.dashboardUrl}
          rel="noreferrer"
          target="_blank"
        >
          Vercel <ExternalLink size={12} />
        </a>
      </div>

      <div className="an-stats">
        <div className="an-stat">
          <span className="an-stat__value">{compact(data.allTime?.visitors ?? 0)}</span>
          <span className="an-stat__label">Visitors, all time</span>
        </div>
        <div className="an-stat">
          <span className="an-stat__value">{compact(data.allTime?.pageviews ?? 0)}</span>
          <span className="an-stat__label">Page views, all time</span>
        </div>
        <div className="an-stat">
          <span className="an-stat__value">{compact(windowViews)}</span>
          <span className="an-stat__label">
            Views, last {windowDays || 7} day{windowDays === 1 ? "" : "s"}
          </span>
        </div>
        <div className="an-stat">
          <span className="an-stat__value">{perVisitor}</span>
          <span className="an-stat__label">Views per visitor</span>
        </div>
      </div>

      <Sparkline trend={data.trend ?? []} />

      <div className="an-breakdowns">
        <BreakdownList rows={data.topPages ?? []} title="Top pages" />
        <BreakdownList rows={data.topReferrers ?? []} title="Referrers" />
        <BreakdownList rows={data.topCountries ?? []} title="Countries" />
      </div>

      {windowViews === 0 ? (
        <p className="chat-result__note">
          No traffic recorded in this window yet.
        </p>
      ) : null}
    </Card>
  );
}
