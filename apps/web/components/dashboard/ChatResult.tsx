"use client";

import { CalendarDays, ExternalLink, Github, Mail, MapPin, Sparkles, Users } from "lucide-react";
import type {
  ClipJobRequest,
  CalendarEvent,
  CalendarSuggestion,
  Carousel,
  CarouselBrief,
  MotionBrief,
  MotionPackage,
  SiteDraft,
  TaskResult
} from "@muse/shared";
import { CarouselBriefView, CarouselView } from "../carousel/CarouselResult";
import { ClipStudio } from "../clips/ClipStudio";
import { MotionBriefView, MotionView } from "../motion/MotionResult";
import { Button } from "../ui/Button";
import type { VideoSkill } from "../../lib/chat-thread";
import { SiteDraftView } from "./SitePreview";

/** Max columns/rows rendered inline before we stop widening the bubble. */
const MAX_COLS = 8;
const MAX_ROWS = 50;

type Row = Record<string, unknown>;

function cell(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function columnsOf(rows: Row[]): string[] {
  const seen: string[] = [];
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.includes(key)) seen.push(key);
    }
  }
  return seen.slice(0, MAX_COLS);
}

function DataTable({ rows }: { rows: Row[] }): JSX.Element {
  const columns = columnsOf(rows);
  const shown = rows.slice(0, MAX_ROWS);

  if (columns.length === 0) {
    return <p className="chat-result__note">No columns to display.</p>;
  }

  return (
    <>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col}>{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, i) => (
              <tr key={i}>
                {columns.map((col) => (
                  <td key={col}>{cell(row[col])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > shown.length ? (
        <p className="chat-result__note">
          Showing {shown.length} of {rows.length} rows.
        </p>
      ) : null}
    </>
  );
}

type CalendarDayData = {
  date: string;
  label: string;
  isToday: boolean;
  events: Array<CalendarEvent & { timeLabel: string }>;
};

/**
 * A week or a day, as an agenda: every day listed (so a free day is visible),
 * then the entries Fezy can take on with a "Do this now?".
 */
function CalendarView({
  days,
  label,
  suggestions,
  total,
  view,
  onSuggestion
}: {
  days: CalendarDayData[];
  label: string;
  suggestions: CalendarSuggestion[];
  total: number;
  view: string;
  onSuggestion?: (suggestion: CalendarSuggestion) => void;
}): JSX.Element {
  const suggestedIds = new Set(suggestions.map((s) => s.eventId));

  return (
    <div className="chat-result">
      <p className="chat-result__note cal-head">
        <CalendarDays size={13} />
        <span>{label}</span>
        <span className="cal-head__count">
          {total} event{total === 1 ? "" : "s"}
        </span>
      </p>

      {days.length === 0 ? (
        <p className="chat-result__note">Nothing found.</p>
      ) : (
        <div className="cal-days">
          {days.map((day) => (
            <section className={`cal-day${day.isToday ? " cal-day--today" : ""}`} key={day.date}>
              <h4 className="cal-day__label">
                {day.label}
                {day.isToday ? <span className="cal-day__today">Today</span> : null}
              </h4>

              {day.events.length === 0 ? (
                <p className="cal-day__free">{view === "week" ? "Free" : "Nothing scheduled"}</p>
              ) : (
                <ul className="cal-events">
                  {day.events.map((event) => (
                    <li className="cal-event" key={`${day.date}-${event.id}`}>
                      <span className="cal-event__time">{event.timeLabel}</span>
                      <span className="cal-event__body">
                        {event.htmlLink ? (
                          <a
                            className="cal-event__title"
                            href={event.htmlLink}
                            rel="noreferrer"
                            target="_blank"
                          >
                            {event.title}
                          </a>
                        ) : (
                          <span className="cal-event__title">{event.title}</span>
                        )}
                        {event.location || event.attendees ? (
                          <span className="cal-event__meta">
                            {event.location ? (
                              <span>
                                <MapPin size={11} /> {event.location}
                              </span>
                            ) : null}
                            {event.attendees ? (
                              <span>
                                <Users size={11} /> {event.attendees}
                              </span>
                            ) : null}
                          </span>
                        ) : null}
                      </span>
                      {suggestedIds.has(event.id) ? (
                        <Sparkles aria-label="Fezy can do this" className="cal-event__spark" size={13} />
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}

      {onSuggestion && suggestions.length > 0 ? (
        <div className="cal-suggestions">
          <p className="cal-suggestions__head">
            <Sparkles size={13} /> Fezy can take {suggestions.length === 1 ? "this" : "these"} off
            your plate
          </p>
          {suggestions.map((suggestion) => (
            <div className="cal-suggest" key={suggestion.eventId}>
              <span className="cal-suggest__text">
                <span className="cal-suggest__event">{suggestion.eventTitle}</span>
                <span className="cal-suggest__label">Fezy can {suggestion.label}.</span>
              </span>
              <Button size="sm" onClick={() => onSuggestion(suggestion)}>
                Do this now?
              </Button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Renders a TaskResult in a readable shape based on what the skill returned,
 * falling back to JSON only for shapes we don't recognise.
 */
export function ChatResult({
  result,
  resultKey,
  onPublishSite,
  onAddWaitlist,
  onSuggestion,
  onApproveBrief,
  onApproveMotionBrief
}: {
  result: TaskResult;
  /** Stable id of the chat message this result belongs to. */
  resultKey?: string;
  /** "Launch it" on a site preview, or "Update the live site" once it's online. */
  onPublishSite?: (site: SiteDraft) => void;
  /** Offered after a deploy so adding a waitlist is one tap. */
  onAddWaitlist?: (repo: string) => void;
  /** "Do this now?" on a calendar entry Fezy can handle itself. */
  onSuggestion?: (suggestion: CalendarSuggestion) => void;
  /** "Make the carousel" on a link brief — the tap is the go-ahead. */
  onApproveBrief?: (url: string, instructions: string, brief: CarouselBrief) => void;
  /** "Make the video" on a link brief — the tap is the go-ahead. */
  onApproveMotionBrief?: (
    url: string,
    instructions: string,
    brief: MotionBrief,
    skill?: VideoSkill
  ) => void;
}): JSX.Element {
  const data = (result.data ?? {}) as Record<string, unknown>;
  // ── Clipping ───────────────────────────────────────────────────────────
  if (data.kind === "clip-job") {
    return <ClipStudio fallbackKey={resultKey ?? "clip-job"} job={data as unknown as ClipJobRequest} />;
  }

  // ── Database Guardian ──────────────────────────────────────────────────
  if (Array.isArray(data.tables)) {
    const tables = data.tables as Array<Record<string, unknown>>;
    return (
      <div className="chat-result">
        <p className="chat-result__note">{tables.length} tables</p>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Table</th>
                <th>Rows</th>
                <th>RLS</th>
              </tr>
            </thead>
            <tbody>
              {tables.map((t, i) => {
                const enabled = Boolean(t.rlsEnabled ?? t.rls_enabled);
                return (
                  <tr key={String(t.table ?? t.name ?? i)}>
                    <td>{cell(t.table ?? t.name)}</td>
                    <td>{cell(t.rowCount ?? 0)}</td>
                    <td>
                      <span className={`inline-status ${enabled ? "online" : "offline"}`}>
                        {enabled ? "Enabled" : "Disabled"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (Array.isArray(data.columns)) {
    const columns = data.columns as Array<Record<string, unknown>>;
    return (
      <div className="chat-result">
        <p className="chat-result__note">{columns.length} columns</p>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Column</th>
                <th>Type</th>
                <th>Nullable</th>
              </tr>
            </thead>
            <tbody>
              {columns.map((c, i) => (
                <tr key={String(c.name ?? i)}>
                  <td>{cell(c.name)}</td>
                  <td>{cell(c.type)}</td>
                  <td>{c.nullable ? "yes" : "no"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // ── Calendar Scout ─────────────────────────────────────────────────────
  if (data.kind === "calendar" && Array.isArray(data.days)) {
    return (
      <CalendarView
        days={data.days as CalendarDayData[]}
        label={typeof data.label === "string" ? data.label : ""}
        suggestions={Array.isArray(data.suggestions) ? (data.suggestions as CalendarSuggestion[]) : []}
        total={typeof data.total === "number" ? data.total : 0}
        view={typeof data.view === "string" ? data.view : "week"}
        onSuggestion={onSuggestion}
      />
    );
  }

  // ── Carousel Maker ─────────────────────────────────────────────────────
  if (data.kind === "carousel" && data.carousel && typeof data.carousel === "object") {
    return (
      <>
        <CarouselView
          carousel={data.carousel as Carousel}
          notes={Array.isArray(data.notes) ? (data.notes as string[]) : []}
          warnings={Array.isArray(data.warnings) ? (data.warnings as string[]) : []}
        />
        <div className="imessage-bubble imessage-bubble--assistant imessage-followup-bubble">
          Done. If anything looks off just lmk and I&rsquo;ll fix it 🫡
        </div>
      </>
    );
  }

  if (data.kind === "carousel-brief" && data.brief && typeof data.url === "string") {
    const brief = data.brief as CarouselBrief;
    const url = data.url;
    const instructions = typeof data.instructions === "string" ? data.instructions : "";

    return (
      <>
        <CarouselBriefView
          brief={brief}
          note={typeof data.note === "string" ? data.note : null}
          url={url}
          onApprove={onApproveBrief ? () => onApproveBrief(url, instructions, brief) : undefined}
        />
        <div className="imessage-bubble imessage-bubble--assistant imessage-followup-bubble">
          Lemme know if anything needs fixing or if I should make the carousel 🎠
        </div>
      </>
    );
  }

  // ── Launch Video and Viral Reel ─────────────────────────────────────────
  if (data.kind === "motion" && data.motion && typeof data.motion === "object") {
    return (
      <>
        <MotionView motion={data.motion as MotionPackage} />
        <div className="imessage-bubble imessage-bubble--assistant imessage-followup-bubble">
          Done. If you don&rsquo;t like anything lmk and I&rsquo;ll sort it 🎬
        </div>
      </>
    );
  }

  if (data.kind === "motion-brief" && data.brief && typeof data.url === "string") {
    const brief = data.brief as MotionBrief;
    const url = data.url;
    const instructions = typeof data.instructions === "string" ? data.instructions : "";
    const skill = data.skill === "viral-reel" ? "viral-reel" : "launch-video";
    return (
      <>
        <MotionBriefView
          brief={brief}
          onApprove={onApproveMotionBrief ? () => onApproveMotionBrief(url, instructions, brief, skill) : undefined}
        />
        <div className="imessage-bubble imessage-bubble--assistant imessage-followup-bubble">
          Lemme know what to fix or if I should make this 🎥
        </div>
      </>
    );
  }

  // ── Counts and waitlists — a headline figure, not a raw table dump ──────
  // These must precede the generic `rows` branch below, which would otherwise
  // swallow them and render a table.
  if (data.kind === "count") {
    const total = typeof data.count === "number" ? data.count : 0;

    return (
      <div className="chat-result">
        <div className="waitlist-count">
          <span className="waitlist-count__n">{total.toLocaleString()}</span>
          <span className="waitlist-count__label">
            row{total === 1 ? "" : "s"}
            {typeof data.table === "string" ? ` in ${data.table}` : ""}
          </span>
        </div>
      </div>
    );
  }

  if (data.kind === "waitlist" && Array.isArray(data.rows)) {
    const rows = data.rows as Row[];
    const total = typeof data.count === "number" ? data.count : rows.length;

    return (
      <div className="chat-result">
        <div className="waitlist-count">
          <span className="waitlist-count__n">{total.toLocaleString()}</span>
          <span className="waitlist-count__label">
            signup{total === 1 ? "" : "s"}
            {typeof data.table === "string" ? ` in ${data.table}` : ""}
          </span>
        </div>

        {rows.length > 0 ? (
          <ul className="waitlist-recent">
            {rows.slice(0, 10).map((row, i) => (
              <li key={String(row.id ?? i)}>
                <span className="waitlist-recent__email">
                  {cell(row.email ?? row.name ?? Object.values(row)[1])}
                </span>
                <span className="waitlist-recent__when">
                  {row.created_at
                    ? new Date(String(row.created_at)).toLocaleDateString()
                    : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        {total > Math.min(rows.length, 10) ? (
          <p className="chat-result__note">
            Showing the {Math.min(rows.length, 10)} most recent.
          </p>
        ) : null}
      </div>
    );
  }

  if (Array.isArray(data.rows)) {
    const rows = data.rows as Row[];

    if (rows.length === 0) {
      return (
        <p className="chat-result__note">
          {typeof result.message === "string" ? result.message : "No rows found."}
        </p>
      );
    }

    // `count` is the table/match total, which can exceed what the limit
    // returned — say so rather than labelling 1 row as 14.
    const total = typeof data.count === "number" ? data.count : rows.length;
    const label =
      total > rows.length
        ? `Showing ${rows.length} of ${total} rows`
        : `${total} row${total === 1 ? "" : "s"}`;

    return (
      <div className="chat-result">
        <p className="chat-result__note">
          {data.found === true && typeof result.message === "string" ? result.message : label}
        </p>
        <DataTable rows={rows} />
      </div>
    );
  }

  if (data.inserted && typeof data.inserted === "object") {
    return (
      <div className="chat-result">
        <p className="chat-result__note">Row inserted</p>
        <DataTable rows={[data.inserted as Row]} />
      </div>
    );
  }

  // ── Site Launcher ──────────────────────────────────────────────────────
  // A working preview beats any amount of text describing the site.
  if (data.kind === "site-preview" && data.site && typeof data.site === "object") {
    return (
      <SiteDraftView
        message={result.message}
        notes={Array.isArray(data.notes) ? (data.notes as string[]) : []}
        site={data.site as SiteDraft}
        onPublish={onPublishSite}
      />
    );
  }

  // Deployed (or repo-only) — labelled, clearly-clickable destinations.
  if (
    (typeof data.siteUrl === "string" && data.siteUrl) ||
    (typeof data.repoUrl === "string" && data.repoUrl)
  ) {
    const siteUrl = typeof data.siteUrl === "string" ? data.siteUrl : "";
    const repoUrl = typeof data.repoUrl === "string" ? data.repoUrl : "";
    const hasWaitlist = Boolean((data.site as SiteDraft | undefined)?.content?.waitlist);

    return (
      <div className="chat-result">
        <div className="link-list">
          {siteUrl ? (
            <a className="link-row" href={siteUrl} rel="noreferrer" target="_blank">
              <ExternalLink className="link-row__icon" size={15} />
              <span className="link-row__text">
                <span className="link-row__label">Live site</span>
                <span className="link-row__url">{siteUrl.replace(/^https?:\/\//, "")}</span>
              </span>
            </a>
          ) : null}

          {repoUrl ? (
            <a className="link-row" href={repoUrl} rel="noreferrer" target="_blank">
              <Github className="link-row__icon" size={15} />
              <span className="link-row__text">
                <span className="link-row__label">Repository</span>
                <span className="link-row__url">
                  {repoUrl.replace(/^https?:\/\/(www\.)?github\.com\//, "")}
                </span>
              </span>
            </a>
          ) : null}
        </div>

        {typeof data.note === "string" ? (
          <p className="chat-result__note">{data.note}</p>
        ) : data.waitlist === true && typeof result.message === "string" ? (
          <p className="chat-result__note">{result.message}</p>
        ) : null}

        {onAddWaitlist && data.waitlist !== true && data.deployed === true && !hasWaitlist && typeof data.repo === "string" ? (
          <div className="chat-result__cta">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onAddWaitlist(data.repo as string)}
            >
              <Mail size={13} /> Add a waitlist
            </Button>
            <span className="chat-result__note">
              Collects signups into your Supabase project.
            </span>
          </div>
        ) : null}
      </div>
    );
  }

  // ── Codebase Patcher ───────────────────────────────────────────────────
  if (Array.isArray(data.commits)) {
    const commits = data.commits as Array<Record<string, unknown>>;
    return (
      <div className="chat-result">
        <p className="chat-result__note">{commits.length} commits</p>
        <ul className="chat-result__list">
          {commits.map((c, i) => (
            <li key={String(c.sha ?? i)}>
              <code>{String(c.sha ?? "").slice(0, 7)}</code>
              <span>{cell(c.message).split("\n")[0]}</span>
              <span className="muted">
                {cell(c.author)}
                {c.date ? ` · ${new Date(String(c.date)).toLocaleDateString()}` : ""}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (Array.isArray(data.tree)) {
    const tree = data.tree as Array<Record<string, unknown>>;
    return (
      <div className="chat-result">
        <p className="chat-result__note">{tree.length} entries</p>
        <ul className="chat-result__list chat-result__list--compact">
          {tree.map((entry, i) => (
            <li key={String(entry.path ?? i)}>
              <code>{cell(entry.path)}</code>
              <span className="muted">{cell(entry.type)}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (typeof data.content === "string") {
    return (
      <div className="chat-result">
        {typeof data.path === "string" ? (
          <p className="chat-result__note">{data.path}</p>
        ) : null}
        <pre className="chat-output">{data.content}</pre>
      </div>
    );
  }

  if (typeof data.commitSha === "string") {
    return (
      <p className="chat-result__note">
        Committed as <code>{data.commitSha.slice(0, 7)}</code>
      </p>
    );
  }

  // ── Vercel ─────────────────────────────────────────────────────────────
  if (data.available === false) {
    return (
      <p className="chat-result__note">
        No Vercel deployment found. Connect Vercel and select a project in Settings.
      </p>
    );
  }

  if (typeof data.status === "string") {
    const state = data.status.toUpperCase();
    const bad = state === "ERROR" || state === "CANCELED";
    return (
      <div className="chat-result">
        <p className="chat-result__note">
          Deployment:{" "}
          <span className={`inline-status ${bad ? "offline" : "online"}`}>{data.status}</span>
        </p>
        {typeof data.url === "string" && data.url ? (
          <p className="chat-result__note">
            <a href={`https://${data.url}`} rel="noreferrer" target="_blank">
              {data.url}
            </a>
          </p>
        ) : null}
      </div>
    );
  }

  if (typeof data.deploymentId === "string") {
    return (
      <p className="chat-result__note">
        Redeploy triggered — <code>{data.deploymentId}</code>
      </p>
    );
  }

  // ── Fallback ───────────────────────────────────────────────────────────
  if (result.message) {
    return <p className="chat-result__note">{result.message}</p>;
  }

  if (!result.data) {
    return <p className="chat-result__note">Done.</p>;
  }

  return <pre className="chat-output">{JSON.stringify(result.data, null, 2)}</pre>;
}
