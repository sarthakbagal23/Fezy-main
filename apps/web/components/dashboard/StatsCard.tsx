"use client";

import { useEffect, useState } from "react";
import { WORKSPACE_HEADER_NAME } from "@muse/shared";
import type { Windowed, WorkspaceStats } from "../../lib/site-stats";
import { weekChange } from "../../lib/stats-question";
import { useWorkspace } from "../workspace/WorkspaceProvider";
import "./stats-card.css";

/** Tags put on a link so visits and signups can be traced to the post that brought them. */
const SHARE_TAGS = ["instagram", "reel", "carousel", "linkedin"];

function Figure({ label, data, total }: { label: string; data: Windowed; total?: number }) {
  return (
    <div className="stats-card__figure">
      <span className="stats-card__n">{(total ?? data.last7d).toLocaleString("en-US")}</span>
      <span className="stats-card__label">{label}</span>
      <span className="stats-card__change">
        {total === undefined ? weekChange(data) : `${data.last7d} this week, ${weekChange(data)}`}
      </span>
    </div>
  );
}

export function StatsCard({ stats }: { stats: WorkspaceStats }): JSX.Element {
  const { signups, views, clicks, topSources, sites, untrackedSites } = stats;
  const [copied, setCopied] = useState("");

  function copy(link: string): void {
    void navigator.clipboard?.writeText(link).then(() => setCopied(link), () => undefined);
  }

  return (
    <div className="stats-card">
      {signups || views || clicks ? (
        <div className="stats-card__figures">
          {signups ? <Figure label="signups in total" data={signups} total={signups.total} /> : null}
          {views ? <Figure label="page views, 7 days" data={views} /> : null}
          {clicks ? <Figure label="link clicks, 7 days" data={clicks} /> : null}
        </div>
      ) : null}

      {!signups ? <p className="stats-card__note">Signups aren&rsquo;t being counted yet. Connect Supabase and add a waitlist to your site.</p> : null}
      {!views && sites.length === 0 ? (
        <p className="stats-card__note">
          {untrackedSites
            ? "Your site was published before visit counting. Publish a change to it to start."
            : "Publish a site with Fezy to count views and link clicks."}
        </p>
      ) : null}

      {topSources.length > 0 ? (
        <div>
          <p className="stats-card__heading">Where they came from, last 7 days</p>
          <ul className="stats-card__sources">
            {topSources.map((row) => (
              <li key={row.source}>
                <span>{row.source}</span>
                <span>
                  {row.views} views · {row.signups} signups
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {sites.slice(0, 2).map((site) => (
        <div key={site.url}>
          <p className="stats-card__heading">Copy a tagged link to {site.title} to see which post works</p>
          <div className="stats-card__links">
            {SHARE_TAGS.map((tag) => {
              const link = `${site.url.replace(/\/+$/, "")}/?ref=${tag}`;
              return (
                <button key={tag} type="button" onClick={() => copy(link)} title={link}>
                  {copied === link ? "Copied" : tag}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** The same card on the dashboard home. Stays out of the way until there's a site or a number. */
export function StatsPanel(): JSX.Element | null {
  const { activeWorkspaceId } = useWorkspace();
  const [stats, setStats] = useState<WorkspaceStats | null>(null);

  useEffect(() => {
    let current = true;
    setStats(null);
    const headers: Record<string, string> = {};
    if (activeWorkspaceId) headers[WORKSPACE_HEADER_NAME] = activeWorkspaceId;
    fetch("/api/stats", { cache: "no-store", headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: WorkspaceStats | null) => {
        if (current) setStats(data);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [activeWorkspaceId]);

  if (!stats || (!stats.signups && stats.sites.length === 0 && !stats.untrackedSites)) return null;
  return <StatsCard stats={stats} />;
}
