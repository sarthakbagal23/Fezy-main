"use client";

import { WORKSPACE_HEADER_NAME, type Finding, type Task } from "@muse/shared";
import { AlertTriangle, ArrowRight, Database, GitBranch, Globe, Plug, Rocket } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Card } from "../ui/Card";
import { Doodle } from "../ui/Doodle";
import { Skeleton } from "../ui/Skeleton";
import { useWorkspace } from "../workspace/WorkspaceProvider";
import { AnalyticsPanel } from "./AnalyticsPanel";
import { StatsPanel } from "./StatsCard";
import { ProductExplainer } from "./ProductExplainer";
import { hasNothingToWatch, useWatching } from "./WatchSummary";

/** Matches the updates page's refresh, so the two views never disagree for long. */
const POLL_MS = 20000;
const CLOCK_MS = 15000;

type Site = {
  id: string;
  title: string;
  siteUrl: string | null;
  repo: string;
};

function relativeTime(value: string | null): string {
  if (!value) return "never";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "unknown";

  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/** "site-launcher / create_site" reads as plumbing; this reads as an event. */
function describeTask(task: Task): string {
  const words = task.action.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function pretty(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/**
 * The home view: everything at a glance.
 *
 * The updates page used to be the landing page, which answered exactly one question
 * ("is anything broken?") and left the rest of the workspace invisible. This
 * keeps that answer first and largest, then adds what the product actually
 * holds — sites, tables, deployments, and what it has been doing.
 */
export function DashboardHome(): JSX.Element {
  const { activeWorkspaceId } = useWorkspace();
  const { watching } = useWatching(activeWorkspaceId);

  const [findings, setFindings] = useState<Finding[] | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [sites, setSites] = useState<Site[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [, setClock] = useState(0);

  const headers = useCallback((): Record<string, string> => {
    const h: Record<string, string> = {};
    if (activeWorkspaceId) h[WORKSPACE_HEADER_NAME] = activeWorkspaceId;
    return h;
  }, [activeWorkspaceId]);

  const load = useCallback(async () => {
    const opts = { cache: "no-store" as const, headers: headers() };

    // Independent panels — one slow or failing endpoint shouldn't blank the
    // others, so each settles on its own.
    const [findingsRes, sitesRes, tasksRes] = await Promise.allSettled([
      fetch("/api/findings", opts),
      fetch("/api/sites", opts),
      fetch("/api/tasks?limit=6", opts)
    ]);

    if (findingsRes.status === "fulfilled" && findingsRes.value.ok) {
      const data = (await findingsRes.value.json()) as {
        findings?: Finding[];
        lastCheckedAt?: string | null;
      };
      setFindings(data.findings ?? []);
      setLastCheckedAt(data.lastCheckedAt ?? null);
    } else {
      setFindings([]);
    }

    if (sitesRes.status === "fulfilled" && sitesRes.value.ok) {
      const data = (await sitesRes.value.json()) as { sites?: Site[] };
      setSites(data.sites ?? []);
    }

    if (tasksRes.status === "fulfilled" && tasksRes.value.ok) {
      const data = (await tasksRes.value.json()) as { tasks?: Task[] };
      setTasks(data.tasks ?? []);
    }
  }, [headers]);

  useEffect(() => {
    setFindings(null);
    void load();
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => void load(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => setClock((n) => n + 1), CLOCK_MS);
    return () => window.clearInterval(timer);
  }, []);

  const open = findings ?? [];
  const critical = open.filter((f) => f.severity === "critical").length;
  const nothingToWatch = hasNothingToWatch(watching);

  const tiles = [
    { icon: Globe, label: "Sites", value: watching?.sites ?? 0, href: "/dashboard/sites" },
    { icon: Database, label: "Tables", value: watching?.tables ?? 0, href: "/dashboard/skills/database-guardian" },
    { icon: GitBranch, label: "Deployments", value: watching?.deployments ?? 0, href: "/dashboard/codebase" },
    { icon: Plug, label: "Repos", value: watching?.repos ?? 0, href: "/dashboard/codebase" }
  ];

  return (
    <div className="dashboard-grid">
      <header className="page-hero">
        <div className="page-hero__text">
          <h1>Overview</h1>
          <p>Everything Fezy is looking after, at a glance.</p>
        </div>
        <Doodle className="page-hero__doodle" priority size={92} variant="computer" />
      </header>

      <ProductExplainer />

      {/* ── Safety first and largest ── */}
      {findings === null ? (
        <Skeleton height={132} />
      ) : nothingToWatch ? (
        <Card className="home-status home-status--void" padding="lg">
          <Doodle className="home-status__doodle" size={64} variant="sit" />
          <div className="home-status__text">
            <h2>Nothing to watch yet</h2>
            <p>
              Fezy monitors your sites and databases around the clock. Build something or
              connect a project to get started.
            </p>
          </div>
          <div className="home-status__actions">
            <Link
              className="ui-btn ui-btn--primary ui-btn--md"
              href="/dashboard/agent?prompt=Build+me+a+landing+page"
            >
              <Rocket size={15} /> Build a site
            </Link>
            <Link className="ui-btn ui-btn--secondary ui-btn--md" href="/dashboard/settings">
              <Plug size={15} /> Connect a project
            </Link>
          </div>
        </Card>
      ) : open.length === 0 ? (
        <Card className="home-status home-status--clear" padding="lg">
          <Doodle className="home-status__doodle" size={64} variant="cheer" />
          <div className="home-status__text">
            <h2>You&rsquo;re all caught up</h2>
            <p>Nothing needs your attention.</p>
            <p className="home-status__checked">
              <span className="home-status__pulse" aria-hidden="true" />
              Checked {relativeTime(lastCheckedAt)}
            </p>
          </div>
          <Link className="home-status__link" href="/dashboard/updates">
            Updates <ArrowRight size={14} />
          </Link>
        </Card>
      ) : (
        <Card className="home-status home-status--alert" padding="lg">
          <AlertTriangle aria-hidden="true" size={34} strokeWidth={1.5} />
          <div className="home-status__text">
            <h2>
              {open.length} open {open.length === 1 ? "issue" : "issues"}
              {critical > 0 ? ` · ${critical} critical` : ""}
            </h2>
            <p>{open[0].title}</p>
            <p className="home-status__checked">
              <span className="home-status__pulse" aria-hidden="true" />
              Checked {relativeTime(lastCheckedAt)}
            </p>
          </div>
          <Link className="home-status__link" href="/dashboard/updates">
            Fix them <ArrowRight size={14} />
          </Link>
        </Card>
      )}

      {/* ── What the workspace holds ── */}
      <div className="home-tiles">
        {tiles.map(({ icon: Icon, label, value, href }) => (
          <Link className="home-tile" href={href} key={label}>
            <Icon aria-hidden="true" className="home-tile__icon" size={16} />
            <span className="home-tile__value">{watching === null ? "—" : value}</span>
            <span className="home-tile__label">{label}</span>
          </Link>
        ))}
      </div>

      {/* ── Traffic, when Vercel is connected ── */}
      <StatsPanel />

      <AnalyticsPanel />

      <div className="home-columns">
        {/* ── Sites ── */}
        <Card padding="md">
          <div className="section-heading">
            <Globe size={18} />
            <h2>Sites</h2>
          </div>

          {sites.length === 0 ? (
            <div className="panel-empty">
              <Doodle size={62} variant="skate" />
              <p>Fezy can build and deploy a site for you in under a minute.</p>
              <Link
                className="ui-btn ui-btn--secondary ui-btn--sm"
                href="/dashboard/agent?prompt=Build+me+a+landing+page"
              >
                <Rocket size={14} /> Build a site
              </Link>
            </div>
          ) : (
            <div className="sites-list">
              {sites.slice(0, 3).map((site) => (
                <a
                  className="site-row"
                  href={site.siteUrl ?? "#"}
                  key={site.id}
                  rel="noreferrer"
                  target="_blank"
                >
                  <Globe className="site-row__icon" size={16} />
                  <span className="site-row__text">
                    <span className="site-row__title">{site.title}</span>
                    <span className="site-row__url">
                      {site.siteUrl ? pretty(site.siteUrl) : `${site.repo} — not deployed`}
                    </span>
                  </span>
                </a>
              ))}
              {sites.length > 3 ? (
                <Link className="home-more" href="/dashboard/sites">
                  All {sites.length} sites <ArrowRight size={13} />
                </Link>
              ) : null}
            </div>
          )}
        </Card>

        {/* ── Recent activity ── */}
        <Card padding="md">
          <div className="section-heading">
            <GitBranch size={18} />
            <h2>Recent activity</h2>
          </div>

          {tasks.length === 0 ? (
            <div className="panel-empty">
              <Doodle size={62} variant="sit" />
              <p>Nothing yet. Anything you run will show up here.</p>
            </div>
          ) : (
            <ul className="home-activity">
              {tasks.map((task) => (
                <li className="home-activity__row" key={task.id}>
                  <span
                    className={`home-activity__dot is-${
                      task.status === "complete" ? "ok" : task.status === "failed" ? "bad" : "idle"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="home-activity__label">{describeTask(task)}</span>
                  <span className="home-activity__when">{relativeTime(task.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
