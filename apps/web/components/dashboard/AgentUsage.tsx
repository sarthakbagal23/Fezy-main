"use client";

import { Gauge } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type Usage = {
  messages: { used: number; limit: number; remaining: number; unlimited: boolean };
  actions: { used: number; limit: number; remaining: number; unlimited: boolean };
  resetsAt: string;
};

function percent(remaining: number, limit: number): number {
  return limit > 0 ? Math.max(0, Math.min(100, (remaining / limit) * 100)) : 0;
}

function resetLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Resets daily";
  return `Resets ${date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
}

function Meter({ label, value }: { label: string; value: Usage["messages"] }): JSX.Element {
  if (value.unlimited) {
    return (
      <div className="agent-usage__meter">
        <div className="agent-usage__meter-head">
          <span>{label}</span>
          <strong>Unlimited</strong>
        </div>
        <span className="agent-usage__detail">Internal testing access</span>
      </div>
    );
  }

  return (
    <div className="agent-usage__meter">
      <div className="agent-usage__meter-head">
        <span>{label}</span>
        <strong>{value.remaining.toLocaleString()} left</strong>
      </div>
      <div
        aria-label={`${value.remaining} of ${value.limit} ${label.toLowerCase()} remaining today`}
        aria-valuemax={value.limit}
        aria-valuemin={0}
        aria-valuenow={value.remaining}
        className="agent-usage__bar"
        role="progressbar"
      >
        <span style={{ width: `${percent(value.remaining, value.limit)}%` }} />
      </div>
      <span className="agent-usage__detail">
        {value.used.toLocaleString()} used of {value.limit.toLocaleString()}
      </span>
    </div>
  );
}

/** A small, server-authoritative view of today's agent allowance. */
export function AgentUsage({ compact = false }: { compact?: boolean }): JSX.Element | null {
  const [usage, setUsage] = useState<Usage | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/usage", { cache: "no-store" });
      if (response.ok) setUsage((await response.json()) as Usage);
    } catch {
      // Usage is informational; never let a small display failure disrupt nav.
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  if (!usage) return null;

  if (compact) {
    const unlimited = usage.messages.unlimited && usage.actions.unlimited;
    return (
      <div className="agent-usage agent-usage--compact" title="Daily agent usage">
        <span className="agent-usage__eyebrow"><Gauge size={13} /> Fezy today</span>
        <strong>{unlimited ? "Unlimited messages" : `${usage.messages.remaining.toLocaleString()} messages left`}</strong>
        <span>{unlimited ? "Unlimited actions" : `${usage.actions.remaining.toLocaleString()} actions left`}</span>
      </div>
    );
  }

  return (
    <section className="agent-usage" aria-label="Daily Fezy usage">
      <div className="agent-usage__head">
        <div>
          <span className="agent-usage__eyebrow"><Gauge size={15} /> Daily usage</span>
          <h2>Today&rsquo;s Fezy allowance</h2>
        </div>
        <span className="agent-usage__reset">{resetLabel(usage.resetsAt)}</span>
      </div>
      <div className="agent-usage__meters">
        <Meter label="Messages" value={usage.messages} />
        <Meter label="Actions" value={usage.actions} />
      </div>
    </section>
  );
}
