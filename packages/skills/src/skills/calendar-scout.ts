import type { CalendarEvent, CalendarSuggestion, TaskResult } from "@muse/shared";
import type { Skill } from "./types.js";

/**
 * Calendar Scout — reads the user's Google Calendar and turns it into
 * something Muse can act on.
 *
 * Three actions: a week summary, a single day, and a free-text search. Every
 * result also carries `suggestions`: entries on the calendar that Muse could
 * do itself ("Landing page for Sunny Bakery" → Site Launcher), so the chat can
 * offer a one-tap "Do this now?". Detection is deliberately heuristic and
 * runs here, not in the router — deterministic, free, and unit-testable.
 *
 * All date math happens in the calendar's own time zone. The backend runs in
 * UTC, and "what's on tomorrow" has to mean the user's tomorrow.
 */

const CALENDAR_API = "https://www.googleapis.com/calendar/v3";
const REQUEST_TIMEOUT_MS = 12000;
const DEFAULT_SEARCH_DAYS = 30;
const MAX_SEARCH_DAYS = 90;
const MAX_SUGGESTIONS = 5;

type ScoutCredentials = {
  accessToken?: string;
  calendarId?: string;
  timeZone?: string;
  /** Which other providers are connected — gates what can be suggested. */
  capabilities?: Capabilities;
};

export type Capabilities = {
  github?: boolean;
  vercel?: boolean;
  supabase?: boolean;
};

/** A calendar date, independent of any instant. */
export type CalendarDate = { year: number; month: number; day: number };

export type CalendarDay = {
  date: string;
  label: string;
  isToday: boolean;
  events: CalendarEvent[];
};

function fail(error: string): TaskResult {
  return { success: false, error };
}

/* ── Time-zone helpers ──────────────────────────────────────────────────── */

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december"
];

function isValidTimeZone(tz: string | undefined): tz is string {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Offset of `tz` from UTC at `date`, in minutes (east positive). */
function tzOffsetMinutes(date: Date, tz: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
  const parts: Record<string, string> = {};
  for (const part of dtf.formatToParts(date)) parts[part.type] = part.value;

  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second)
  );

  return Math.round((asUtc - date.getTime()) / 60000);
}

/** The calendar date `instant` falls on in `tz`. */
export function dateInZone(instant: Date, tz: string): CalendarDate {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  const parts: Record<string, string> = {};
  for (const part of dtf.formatToParts(instant)) parts[part.type] = part.value;

  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
}

/** Local midnight of a calendar date in `tz`, as an instant. */
export function startOfDayInZone(date: CalendarDate, tz: string): Date {
  const guess = Date.UTC(date.year, date.month - 1, date.day, 0, 0, 0);
  // Refine once: the offset can differ on a DST-transition day.
  const first = tzOffsetMinutes(new Date(guess), tz);
  const candidate = new Date(guess - first * 60000);
  const second = tzOffsetMinutes(candidate, tz);

  return second === first ? candidate : new Date(guess - second * 60000);
}

export function addDays(date: CalendarDate, days: number): CalendarDate {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + days, 12));
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() };
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(date: CalendarDate): number {
  return new Date(Date.UTC(date.year, date.month - 1, date.day, 12)).getUTCDay();
}

export function isoDate(date: CalendarDate): string {
  const mm = String(date.month).padStart(2, "0");
  const dd = String(date.day).padStart(2, "0");
  return `${date.year}-${mm}-${dd}`;
}

function parseIsoDate(value: string): CalendarDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

function sameDate(a: CalendarDate, b: CalendarDate): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

function compareDates(a: CalendarDate, b: CalendarDate): number {
  return isoDate(a) < isoDate(b) ? -1 : isoDate(a) > isoDate(b) ? 1 : 0;
}

/** A noon-UTC instant for a calendar date — safe to format with timeZone "UTC". */
function noonUtc(date: CalendarDate): Date {
  return new Date(Date.UTC(date.year, date.month - 1, date.day, 12));
}

/**
 * Intl pads with narrow no-break spaces (U+202F) and joins ranges with a bare
 * en dash; plain spaces and a spaced dash read and wrap like ordinary text.
 */
function tidy(label: string): string {
  return label.replace(/[  ]/g, " ").replace(/\s?[–-]\s?/, " – ");
}

/** "Mon, Sep 1" */
export function dayLabel(date: CalendarDate): string {
  return tidy(
    new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: "UTC"
    }).format(noonUtc(date))
  );
}

/** "Sep 1 – 7" or "Sep 29 – Oct 5" (inclusive end). */
export function rangeLabel(start: CalendarDate, endInclusive: CalendarDate): string {
  const fmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return tidy(fmt.formatRange(noonUtc(start), noonUtc(endInclusive)));
}

/** "9:00 – 10:30 AM", in the calendar's zone. */
function timeLabel(start: Date, end: Date, tz: string): string {
  const fmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz });

  if (end.getTime() <= start.getTime()) return tidy(fmt.format(start));

  return tidy(fmt.formatRange(start, end));
}

/* ── Natural-language dates ────────────────────────────────────────────── */

/**
 * Resolves what a user calls a day — "tomorrow", "friday", "next monday",
 * "sept 12", "9/12", "2026-09-12" — to a calendar date, relative to `today`.
 * Returns null when it can't be read, so the skill can ask instead of guess.
 */
export function resolveDate(input: string, today: CalendarDate): CalendarDate | null {
  const text = input.trim().toLowerCase().replace(/[.,]+$/, "");
  if (!text) return null;

  if (["today", "now", "tonight", "this morning", "this afternoon", "this evening"].includes(text)) {
    return today;
  }
  if (text === "tomorrow" || text === "tmrw") return addDays(today, 1);
  if (text === "yesterday") return addDays(today, -1);
  if (/^(the )?day after tomorrow$/.test(text)) return addDays(today, 2);

  const inDays = /^in (\d{1,2}) days?$/.exec(text);
  if (inDays) return addDays(today, Number(inDays[1]));

  const iso = parseIsoDate(text);
  if (iso) return iso;

  // Weekday, optionally prefixed: "friday", "this friday", "next friday".
  const weekday = /^(?:(this|next|coming) )?([a-z]+)$/.exec(text);
  if (weekday) {
    const index = WEEKDAYS.findIndex((name) => name === weekday[2] || name.slice(0, 3) === weekday[2]);
    if (index >= 0) {
      const todayIndex = weekdayOf(today);
      let ahead = (index - todayIndex + 7) % 7;
      // "next friday" is never today; a bare "friday" on a Friday is today.
      if (weekday[1] === "next" && ahead === 0) ahead = 7;
      return addDays(today, ahead);
    }
  }

  // US numeric: 9/12 or 9/12/2026.
  const numeric = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(text);
  if (numeric) {
    const year = numeric[3] ? Number(numeric[3].length === 2 ? `20${numeric[3]}` : numeric[3]) : today.year;
    return normalise({ year, month: Number(numeric[1]), day: Number(numeric[2]) }, today);
  }

  // "sept 12", "september 12th 2026", "12 september", "12th sep".
  const monthFirst = /^([a-z]+)\.? (\d{1,2})(?:st|nd|rd|th)?(?:,? (\d{4}))?$/.exec(text);
  const dayFirst = /^(\d{1,2})(?:st|nd|rd|th)? ([a-z]+)\.?(?:,? (\d{4}))?$/.exec(text);
  const named = monthFirst
    ? { month: monthFirst[1], day: monthFirst[2], year: monthFirst[3] }
    : dayFirst
      ? { month: dayFirst[2], day: dayFirst[1], year: dayFirst[3] }
      : null;

  if (named) {
    const month = MONTHS.findIndex((name) => name === named.month || name.slice(0, 3) === named.month.slice(0, 3));
    if (month >= 0) {
      return normalise(
        { year: named.year ? Number(named.year) : today.year, month: month + 1, day: Number(named.day) },
        today
      );
    }
  }

  return null;
}

/** Rejects impossible dates; a year-less date in the past rolls to next year. */
function normalise(date: CalendarDate, today: CalendarDate): CalendarDate | null {
  const probe = new Date(Date.UTC(date.year, date.month - 1, date.day, 12));
  if (probe.getUTCMonth() !== date.month - 1 || probe.getUTCDate() !== date.day) return null;

  if (date.year === today.year && compareDates(date, today) < 0) {
    const nextYear = { ...date, year: date.year + 1 };
    // Feb 29 doesn't always exist next year.
    return normalise(nextYear, today) ? nextYear : date;
  }

  return date;
}

export type WeekChoice = "this" | "next" | "last";

/** Monday-to-Sunday window containing (or adjacent to) today. */
export function weekRange(today: CalendarDate, which: WeekChoice): { start: CalendarDate; end: CalendarDate } {
  const offsetToMonday = (weekdayOf(today) + 6) % 7;
  const monday = addDays(today, -offsetToMonday + (which === "next" ? 7 : which === "last" ? -7 : 0));

  return { start: monday, end: addDays(monday, 6) };
}

function parseWeekChoice(value: unknown): WeekChoice {
  const text = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (/\b(next|coming|upcoming)\b/.test(text)) return "next";
  if (/\b(last|previous|past)\b/.test(text)) return "last";
  return "this";
}

/* ── Google Calendar API ───────────────────────────────────────────────── */

type GoogleEvent = {
  id?: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
  attendees?: Array<{ self?: boolean }>;
};

async function fetchEvents(
  credentials: { accessToken: string; calendarId: string; timeZone: string },
  timeMin: Date,
  timeMax: Date,
  query?: string
): Promise<CalendarEvent[]> {
  const params = new URLSearchParams({
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "250",
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    timeZone: credentials.timeZone
  });
  if (query) params.set("q", query);

  const url = `${CALENDAR_API}/calendars/${encodeURIComponent(credentials.calendarId)}/events?${params}`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${credentials.accessToken}`, Accept: "application/json" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });

  if (response.status === 401) {
    throw new Error("Google rejected the calendar token. Reconnect Google Calendar in Settings.");
  }
  if (response.status === 403) {
    throw new Error(
      "Google Calendar access was denied. Reconnect Google Calendar and grant calendar access."
    );
  }
  if (response.status === 404) {
    throw new Error("That calendar no longer exists. Pick another one in Settings.");
  }
  if (!response.ok) {
    throw new Error(`Google Calendar returned HTTP ${response.status}.`);
  }

  const payload = (await response.json()) as { items?: GoogleEvent[] };
  const events: CalendarEvent[] = [];

  for (const item of payload.items ?? []) {
    if (!item.id || item.status === "cancelled") continue;

    const allDay = Boolean(item.start?.date);
    const start = item.start?.dateTime ?? item.start?.date;
    const end = item.end?.dateTime ?? item.end?.date ?? start;
    if (!start || !end) continue;

    // Everyone but the user; a solo event has no attendees worth counting.
    const others = (item.attendees ?? []).filter((a) => !a.self).length;

    events.push({
      id: item.id,
      title: item.summary?.trim() || "(No title)",
      start,
      end,
      allDay,
      ...(item.location ? { location: item.location } : {}),
      ...(item.description ? { description: item.description.slice(0, 500) } : {}),
      ...(item.htmlLink ? { htmlLink: item.htmlLink } : {}),
      ...(others > 0 ? { attendees: others } : {})
    });
  }

  return events;
}

/* ── Shaping ───────────────────────────────────────────────────────────── */

type ShapedEvent = CalendarEvent & { timeLabel: string };

/** The calendar dates an event occupies, in the calendar's zone. */
function daysCovered(event: CalendarEvent, tz: string): CalendarDate[] {
  if (event.allDay) {
    const start = parseIsoDate(event.start);
    const endExclusive = parseIsoDate(event.end);
    if (!start) return [];

    const days: CalendarDate[] = [];
    let cursor = start;
    // Google's all-day end is exclusive; cap the walk so a bad payload can't spin.
    for (let i = 0; i < 31; i += 1) {
      days.push(cursor);
      cursor = addDays(cursor, 1);
      if (!endExclusive || compareDates(cursor, endExclusive) >= 0) break;
    }
    return days;
  }

  return [dateInZone(new Date(event.start), tz)];
}

/**
 * Groups events by calendar day across [start, end]. Every day in the window
 * is present — in a week summary, "Wednesday: nothing" is real information.
 */
export function groupByDay(
  events: CalendarEvent[],
  start: CalendarDate,
  end: CalendarDate,
  today: CalendarDate,
  tz: string,
  { includeEmpty }: { includeEmpty: boolean }
): CalendarDay[] {
  const byDate = new Map<string, ShapedEvent[]>();

  for (const event of events) {
    const shaped: ShapedEvent = {
      ...event,
      timeLabel: event.allDay ? "All day" : timeLabel(new Date(event.start), new Date(event.end), tz)
    };

    for (const day of daysCovered(event, tz)) {
      if (compareDates(day, start) < 0 || compareDates(day, end) > 0) continue;
      const key = isoDate(day);
      const bucket = byDate.get(key) ?? [];
      bucket.push(shaped);
      byDate.set(key, bucket);
    }
  }

  const days: CalendarDay[] = [];
  for (let cursor = start; compareDates(cursor, end) <= 0; cursor = addDays(cursor, 1)) {
    const key = isoDate(cursor);
    const bucket = byDate.get(key) ?? [];
    if (bucket.length === 0 && !includeEmpty) continue;

    // All-day first, then by start time — the order a calendar shows them.
    bucket.sort((a, b) => {
      if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
      return a.start < b.start ? -1 : a.start > b.start ? 1 : 0;
    });

    days.push({ date: key, label: dayLabel(cursor), isToday: sameDate(cursor, today), events: bucket });
  }

  return days;
}

/* ── "Do this now?" detection ──────────────────────────────────────────── */

// "review" is deliberately absent: "Review waitlist signups" is a task Muse
// can do, and "code review meeting" is still caught by "meeting".
const MEETING_WORDS =
  /\b(meeting|meet|call|sync|standup|stand-up|interview|1:1|1-1|one on one|discuss|discussion|planning|retro|demo|workshop|office hours|lunch|dinner|coffee)\b/i;

const SITE_NOUN = /\b(landing page|website|web site|webpage|web page|homepage|home page|site|portfolio|launch page|waitlist page|one-pager|one pager)\b/i;
const BUILD_VERB = /\b(build|make|create|launch|ship|design|set ?up|start|put up|spin up|draft|mock ?up|prototype|code)\b/i;
const DEPLOY = /\b(redeploy|re-deploy|deploy|release|push (it )?to prod(uction)?|go live|publish the (site|app))\b/i;
const CHECK_DEPLOY = /\b(check|verify|confirm|look at|is)\b.*\b(deploy(ment|ed)?|prod(uction)?|build)\b/i;
const RLS = /\b(rls|row[- ]level security|database security|db security|security audit|secure (the |my )?(db|database|tables|data)|check (the |my )?(db|database) (security|policies))\b/i;
const ENABLE_RLS = /\benable (rls|row[- ]level security) (on|for) (the )?([a-z_][a-z0-9_]*)\b/i;
const WAITLIST = /\b(waitlist|wait list|sign-?ups?|subscribers|signup list)\b/i;
const LOOK_AT = /\b(check|review|count|how many|look at|go through|read|see)\b/i;
const COMMITS = /\b(commits?|git history|git log|what (was|got) (committed|pushed)|recent changes)\b/i;

function lowerFirst(value: string): string {
  return value.charAt(0).toLowerCase() + value.slice(1);
}

/** The event title stripped of "TODO:", "[work]", trailing punctuation, etc. */
function cleanTitle(title: string): string {
  return title
    .replace(/^\s*(todo|task|reminder)\s*[:\-–]\s*/i, "")
    .replace(/^\s*\[[^\]]*\]\s*/, "")
    .replace(/[.!\s]+$/, "")
    .trim();
}

/**
 * Finds calendar entries Muse could do itself and pairs each with a
 * ready-to-run intent. Read-only or preview actions are suggested freely;
 * anything that touches a provider is gated on that provider being connected,
 * so a "Do this now?" never lands on "connect X first".
 */
export function suggestTasks(
  events: CalendarEvent[],
  capabilities: Capabilities = {}
): CalendarSuggestion[] {
  const suggestions: CalendarSuggestion[] = [];
  const seen = new Set<string>();

  for (const event of events) {
    const title = cleanTitle(event.title);
    if (!title || title === "(No title)") continue;

    const haystack = `${title} ${event.description ?? ""}`;
    if (MEETING_WORDS.test(haystack)) continue;

    const suggestion = suggestFor(event, title, haystack, capabilities);
    if (!suggestion) continue;

    const key = `${suggestion.intent.skill}/${suggestion.intent.action}/${JSON.stringify(suggestion.intent.params)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    suggestions.push(suggestion);
    if (suggestions.length >= MAX_SUGGESTIONS) break;
  }

  return suggestions;
}

function suggestFor(
  event: CalendarEvent,
  title: string,
  haystack: string,
  capabilities: Capabilities
): CalendarSuggestion | null {
  const base = { eventId: event.id, eventTitle: event.title };

  // A site to build. Previewed rather than launched: the preview result
  // already carries a one-tap "Launch it", and drafting creates nothing.
  if (SITE_NOUN.test(haystack) && (BUILD_VERB.test(haystack) || /\bfor\b/i.test(title))) {
    const prompt = BUILD_VERB.test(title) ? title : `Build ${lowerFirst(title)}`;
    return {
      ...base,
      label: `draft ${lowerFirst(title.replace(BUILD_VERB, "").replace(/^\s*(a|an|the|me)\s+/i, "").trim() || title)} and preview it`,
      prompt,
      intent: { skill: "site-launcher", action: "preview_site", params: { idea: prompt } }
    };
  }

  if (capabilities.supabase) {
    const enable = ENABLE_RLS.exec(haystack);
    if (enable) {
      const table = enable[4].toLowerCase();
      return {
        ...base,
        label: `enable row-level security on ${table}`,
        prompt: `Enable RLS on ${table}`,
        intent: { skill: "database-guardian", action: "enable_rls", params: { table } }
      };
    }

    if (RLS.test(haystack)) {
      return {
        ...base,
        label: "check row-level security across your tables",
        prompt: "Check RLS status",
        intent: { skill: "database-guardian", action: "rls_status", params: {} }
      };
    }

    if (WAITLIST.test(haystack) && LOOK_AT.test(haystack)) {
      return {
        ...base,
        label: "pull up the latest waitlist signups",
        prompt: "Show me the latest waitlist signups",
        intent: { skill: "site-launcher", action: "get_waitlist_signups", params: {} }
      };
    }
  }

  if (capabilities.vercel) {
    if (CHECK_DEPLOY.test(haystack)) {
      return {
        ...base,
        label: "check the deployment status",
        prompt: "Check deployment status",
        intent: { skill: "codebase-patcher", action: "get_deploy_status", params: {} }
      };
    }

    if (DEPLOY.test(haystack)) {
      return {
        ...base,
        label: "redeploy production",
        prompt: "Redeploy production",
        intent: { skill: "codebase-patcher", action: "trigger_redeploy", params: {} }
      };
    }
  }

  if (capabilities.github && COMMITS.test(haystack) && LOOK_AT.test(haystack)) {
    return {
      ...base,
      label: "show the recent commits",
      prompt: "Show my recent commits",
      intent: { skill: "codebase-patcher", action: "get_commits", params: {} }
    };
  }

  return null;
}

/* ── Skill ─────────────────────────────────────────────────────────────── */

type ResolvedCredentials = {
  accessToken: string;
  calendarId: string;
  timeZone: string;
  capabilities: Capabilities;
};

function resolveCredentials(credentials: unknown): ResolvedCredentials | TaskResult {
  const creds = (credentials ?? {}) as ScoutCredentials;

  if (!creds.accessToken) {
    return fail(
      "Google Calendar isn't connected. Connect it in Settings and Muse can read your schedule."
    );
  }

  return {
    accessToken: creds.accessToken,
    calendarId: creds.calendarId || "primary",
    timeZone: isValidTimeZone(creds.timeZone) ? creds.timeZone : "UTC",
    capabilities: creds.capabilities ?? {}
  };
}

function isFailure(value: ResolvedCredentials | TaskResult): value is TaskResult {
  return "success" in value;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function busiest(days: CalendarDay[]): CalendarDay | null {
  let top: CalendarDay | null = null;
  for (const day of days) {
    if (day.events.length > 0 && (!top || day.events.length > top.events.length)) top = day;
  }
  return top;
}

function suggestionNote(suggestions: CalendarSuggestion[]): string {
  return suggestions.length > 0
    ? ` Muse can take ${suggestions.length === 1 ? "one of these" : `${suggestions.length} of these`} off your plate.`
    : "";
}

export const calendarScout: Skill = {
  name: "calendar-scout",
  actions: ["summarize_week", "get_day", "find_events"],

  async execute(action, params, credentials): Promise<TaskResult> {
    const resolved = resolveCredentials(credentials);
    if (isFailure(resolved)) return resolved;

    const { timeZone } = resolved;
    const now = new Date();
    const today = dateInZone(now, timeZone);

    try {
      if (action === "summarize_week") {
        const which = parseWeekChoice(params.week);
        const { start, end } = weekRange(today, which);
        const events = await fetchEvents(
          resolved,
          startOfDayInZone(start, timeZone),
          startOfDayInZone(addDays(end, 1), timeZone)
        );
        const days = groupByDay(events, start, end, today, timeZone, { includeEmpty: true });
        const suggestions = which === "last" ? [] : suggestTasks(events, resolved.capabilities);
        const top = busiest(days);
        const label = `${which === "this" ? "This" : which === "next" ? "Next" : "Last"} week · ${rangeLabel(start, end)}`;

        return {
          success: true,
          message:
            events.length === 0
              ? `Nothing on the calendar ${which} week.`
              : `${plural(events.length, "event")} ${which} week.` +
                (top ? ` ${top.label.split(",")[0]} is the busiest day with ${top.events.length}.` : "") +
                suggestionNote(suggestions),
          data: {
            kind: "calendar",
            view: "week",
            label,
            timeZone,
            rangeStart: isoDate(start),
            rangeEnd: isoDate(end),
            days,
            total: events.length,
            suggestions
          }
        };
      }

      if (action === "get_day") {
        const raw = typeof params.date === "string" && params.date.trim() ? params.date : "today";
        const date = resolveDate(raw, today);

        if (!date) {
          return fail(
            `I couldn't work out which day "${raw}" is. Try "tomorrow", "Friday", or a date like Sep 12.`
          );
        }

        const events = await fetchEvents(
          resolved,
          startOfDayInZone(date, timeZone),
          startOfDayInZone(addDays(date, 1), timeZone)
        );
        const days = groupByDay(events, date, date, today, timeZone, { includeEmpty: true });
        const inPast = compareDates(date, today) < 0;
        const suggestions = inPast ? [] : suggestTasks(events, resolved.capabilities);
        const when = sameDate(date, today)
          ? "today"
          : sameDate(date, addDays(today, 1))
            ? "tomorrow"
            : `on ${dayLabel(date)}`;

        return {
          success: true,
          message:
            events.length === 0
              ? `Nothing scheduled ${when}.`
              : `${plural(events.length, "event")} ${when}.${suggestionNote(suggestions)}`,
          data: {
            kind: "calendar",
            view: "day",
            label: dayLabel(date),
            timeZone,
            rangeStart: isoDate(date),
            rangeEnd: isoDate(date),
            days,
            total: events.length,
            suggestions
          }
        };
      }

      if (action === "find_events") {
        const query = typeof params.query === "string" ? params.query.trim() : "";
        if (!query) return fail("What should I look for? Give me a word or two from the event.");

        const requested = Number(params.days);
        const span = Number.isFinite(requested) && requested > 0
          ? Math.min(Math.floor(requested), MAX_SEARCH_DAYS)
          : DEFAULT_SEARCH_DAYS;
        const end = addDays(today, span - 1);

        const events = await fetchEvents(
          resolved,
          startOfDayInZone(today, timeZone),
          startOfDayInZone(addDays(end, 1), timeZone),
          query
        );
        const days = groupByDay(events, today, end, today, timeZone, { includeEmpty: false });
        const suggestions = suggestTasks(events, resolved.capabilities);

        return {
          success: true,
          message:
            events.length === 0
              ? `No events matching "${query}" in the next ${span} days.`
              : `${plural(events.length, "event")} matching "${query}" in the next ${span} days.${suggestionNote(suggestions)}`,
          data: {
            kind: "calendar",
            view: "search",
            label: `"${query}" · next ${span} days`,
            query,
            timeZone,
            rangeStart: isoDate(today),
            rangeEnd: isoDate(end),
            days,
            total: events.length,
            suggestions
          }
        };
      }

      return fail(`Unknown action "${action}" for calendar-scout.`);
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Calendar request failed.");
    }
  }
};
