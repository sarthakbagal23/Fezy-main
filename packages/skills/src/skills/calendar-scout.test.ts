import { describe, expect, it } from "vitest";
import type { CalendarEvent } from "@muse/shared";
import {
  addDays,
  dateInZone,
  groupByDay,
  isoDate,
  rangeLabel,
  resolveDate,
  startOfDayInZone,
  suggestTasks,
  weekRange
} from "./calendar-scout.js";

// Friday, 4 September 2026.
const TODAY = { year: 2026, month: 9, day: 4 };

function event(overrides: Partial<CalendarEvent> & { title: string }): CalendarEvent {
  return {
    id: overrides.title.toLowerCase().replace(/\W+/g, "-"),
    start: "2026-09-07T14:00:00Z",
    end: "2026-09-07T15:00:00Z",
    allDay: false,
    ...overrides
  };
}

describe("resolveDate", () => {
  it("reads relative days", () => {
    expect(resolveDate("today", TODAY)).toEqual(TODAY);
    expect(resolveDate("tomorrow", TODAY)).toEqual({ year: 2026, month: 9, day: 5 });
    expect(resolveDate("day after tomorrow", TODAY)).toEqual({ year: 2026, month: 9, day: 6 });
    expect(resolveDate("in 3 days", TODAY)).toEqual({ year: 2026, month: 9, day: 7 });
  });

  it("resolves weekdays to the next occurrence, today included", () => {
    expect(resolveDate("friday", TODAY)).toEqual(TODAY);
    expect(resolveDate("Monday", TODAY)).toEqual({ year: 2026, month: 9, day: 7 });
    expect(resolveDate("this sat", TODAY)).toEqual({ year: 2026, month: 9, day: 5 });
    // "next friday" on a Friday is a week out, never today.
    expect(resolveDate("next friday", TODAY)).toEqual({ year: 2026, month: 9, day: 11 });
  });

  it("reads written and numeric dates, rolling past dates to next year", () => {
    expect(resolveDate("2026-09-12", TODAY)).toEqual({ year: 2026, month: 9, day: 12 });
    expect(resolveDate("9/12", TODAY)).toEqual({ year: 2026, month: 9, day: 12 });
    expect(resolveDate("sept 12", TODAY)).toEqual({ year: 2026, month: 9, day: 12 });
    expect(resolveDate("September 12th, 2026", TODAY)).toEqual({ year: 2026, month: 9, day: 12 });
    expect(resolveDate("12 Sep", TODAY)).toEqual({ year: 2026, month: 9, day: 12 });
    expect(resolveDate("Jan 3", TODAY)).toEqual({ year: 2027, month: 1, day: 3 });
  });

  it("returns null for things it can't read", () => {
    expect(resolveDate("whenever", TODAY)).toBeNull();
    expect(resolveDate("Feb 31", TODAY)).toBeNull();
    expect(resolveDate("", TODAY)).toBeNull();
  });
});

describe("weekRange", () => {
  it("is Monday to Sunday around today", () => {
    const { start, end } = weekRange(TODAY, "this");
    expect(isoDate(start)).toBe("2026-08-31");
    expect(isoDate(end)).toBe("2026-09-06");
  });

  it("shifts whole weeks", () => {
    expect(isoDate(weekRange(TODAY, "next").start)).toBe("2026-09-07");
    expect(isoDate(weekRange(TODAY, "last").end)).toBe("2026-08-30");
  });

  it("labels a range that crosses a month", () => {
    const { start, end } = weekRange(TODAY, "this");
    expect(rangeLabel(start, end)).toBe("Aug 31 – Sep 6");
  });
});

describe("time zones", () => {
  it("computes local midnight for a zone west of UTC", () => {
    const midnight = startOfDayInZone(TODAY, "America/New_York");
    expect(midnight.toISOString()).toBe("2026-09-04T04:00:00.000Z");
    expect(dateInZone(midnight, "America/New_York")).toEqual(TODAY);
  });

  it("puts a late-evening UTC instant on the right local day", () => {
    // 23:30 UTC on the 4th is already the 5th in Tokyo.
    expect(dateInZone(new Date("2026-09-04T23:30:00Z"), "Asia/Tokyo")).toEqual({
      year: 2026,
      month: 9,
      day: 5
    });
  });

  it("adds days across month ends", () => {
    expect(addDays({ year: 2026, month: 8, day: 30 }, 3)).toEqual({ year: 2026, month: 9, day: 2 });
  });
});

describe("groupByDay", () => {
  it("keeps empty days for a week view and drops them for search", () => {
    const events = [event({ title: "Standup", start: "2026-09-08T13:00:00Z", end: "2026-09-08T13:15:00Z" })];
    const start = { year: 2026, month: 9, day: 7 };
    const end = { year: 2026, month: 9, day: 9 };

    const week = groupByDay(events, start, end, TODAY, "America/New_York", { includeEmpty: true });
    expect(week.map((d) => d.events.length)).toEqual([0, 1, 0]);
    expect(week[1].label).toBe("Tue, Sep 8");
    expect((week[1].events[0] as { timeLabel: string }).timeLabel).toBe("9:00 – 9:15 AM");

    const search = groupByDay(events, start, end, TODAY, "America/New_York", { includeEmpty: false });
    expect(search).toHaveLength(1);
  });

  it("spreads a multi-day all-day event across each day", () => {
    const events = [event({ title: "Conference", start: "2026-09-07", end: "2026-09-10", allDay: true })];
    const days = groupByDay(
      events,
      { year: 2026, month: 9, day: 7 },
      { year: 2026, month: 9, day: 13 },
      TODAY,
      "UTC",
      { includeEmpty: true }
    );
    expect(days.map((d) => d.events.length)).toEqual([1, 1, 1, 0, 0, 0, 0]);
    expect((days[0].events[0] as { timeLabel: string }).timeLabel).toBe("All day");
  });
});

describe("suggestTasks", () => {
  it("offers to draft a site without needing any connection", () => {
    const [s] = suggestTasks([event({ title: "Landing page for Sunny Bakery" })]);
    expect(s.intent).toEqual({
      skill: "site-launcher",
      action: "preview_site",
      params: { idea: "Build landing page for Sunny Bakery" }
    });
    expect(s.prompt).toBe("Build landing page for Sunny Bakery");
    expect(s.label).toBe("draft landing page for Sunny Bakery and preview it");
  });

  it("keeps the user's own verb when they wrote one", () => {
    const [s] = suggestTasks([event({ title: "TODO: Make a portfolio site for my photography" })]);
    expect(s.prompt).toBe("Make a portfolio site for my photography");
  });

  it("gates provider actions on what is connected", () => {
    const events = [
      event({ title: "Deploy v2" }),
      event({ title: "Check RLS status" }),
      event({ title: "Review waitlist signups" }),
      event({ title: "Go through recent commits" })
    ];

    expect(suggestTasks(events, {})).toEqual([]);

    const all = suggestTasks(events, { github: true, vercel: true, supabase: true });
    expect(all.map((s) => `${s.intent.skill}/${s.intent.action}`)).toEqual([
      "codebase-patcher/trigger_redeploy",
      "database-guardian/rls_status",
      "site-launcher/get_waitlist_signups",
      "codebase-patcher/get_commits"
    ]);
  });

  it("extracts the table from an enable-RLS entry", () => {
    const [s] = suggestTasks([event({ title: "Enable RLS on users" })], { supabase: true });
    expect(s.intent).toEqual({
      skill: "database-guardian",
      action: "enable_rls",
      params: { table: "users" }
    });
  });

  it("prefers a status check over a redeploy when the entry says check", () => {
    const [s] = suggestTasks([event({ title: "Check production deployment" })], { vercel: true });
    expect(s.intent.action).toBe("get_deploy_status");
  });

  it("ignores meetings and untitled entries", () => {
    const events = [
      event({ title: "Website redesign meeting" }),
      event({ title: "Deploy planning call" }),
      event({ title: "(No title)" }),
      event({ title: "Dentist" })
    ];
    expect(suggestTasks(events, { vercel: true })).toEqual([]);
  });

  it("collapses duplicate intents and caps the list", () => {
    const events = Array.from({ length: 8 }, (_, i) => event({ title: `Deploy hotfix ${i}`, id: `d${i}` }));
    expect(suggestTasks(events, { vercel: true })).toHaveLength(1);
  });
});
