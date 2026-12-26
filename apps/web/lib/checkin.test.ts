import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import {
  composeCheckin,
  readCheckinPreference,
  renderCheckinEmail,
  runCheckinForWorkspace,
  runCheckinSweep,
  type CheckinDeps
} from "./checkin";
import type { WorkspaceStats } from "./site-stats";

const NOW = new Date("2026-12-28T14:00:00.000Z");

function stats(overrides: Partial<WorkspaceStats> = {}): WorkspaceStats {
  return {
    trackedSites: 1,
    signups: { last24h: 2, last7d: 12, prev7d: 5, total: 40 },
    views: { last24h: 10, last7d: 80, prev7d: 100 },
    clicks: { last24h: 0, last7d: 9, prev7d: 9 },
    topSources: [],
    sites: [{ title: "Bakery", url: "https://bakery.vercel.app" }],
    ...overrides
  };
}

const zero = { last24h: 0, last7d: 0, prev7d: 0 };

type Row = {
  id: string;
  owner_id: string;
  checkin_enabled: boolean;
  last_checkin_at: string | null;
};

/** Just enough of the query builder for the calls checkin.ts makes. */
function fakeSupabase(rows: Row[], options: { error?: { code: string; message: string } } = {}): SupabaseClient {
  const from = () => {
    const filters: ((row: Row) => boolean)[] = [];
    let patch: Partial<Row> | null = null;
    let single = false;

    const run = () => {
      if (options.error) return { data: null, error: options.error };
      const matched = rows.filter((row) => filters.every((matches) => matches(row)));
      if (patch) matched.forEach((row) => Object.assign(row, patch));
      const copies = matched.map((row) => ({ ...row }));
      return { data: single ? copies[0] ?? null : copies, error: null };
    };

    const builder = {
      select: () => builder,
      order: () => builder,
      update: (value: Partial<Row>) => {
        patch = value;
        return builder;
      },
      eq: (column: keyof Row, value: unknown) => {
        filters.push((row) => row[column] === value);
        return builder;
      },
      or: (expression: string) => {
        const cutoff = /last_checkin_at\.lt\."([^"]+)"/.exec(expression)?.[1] ?? "";
        filters.push((row) => row.last_checkin_at === null || row.last_checkin_at < cutoff);
        return builder;
      },
      maybeSingle: () => {
        single = true;
        return builder;
      },
      then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
        Promise.resolve(run()).then(resolve, reject)
    };
    return builder;
  };

  return {
    from,
    auth: { admin: { getUserById: async (id: string) => ({ data: { user: { email: `${id}@example.com` } } }) } }
  } as unknown as SupabaseClient;
}

function deps(overrides: Partial<CheckinDeps> = {}): CheckinDeps {
  return {
    getStats: vi.fn(async () => stats()),
    sendEmail: vi.fn(async () => true),
    sendPush: vi.fn(async () => 0),
    now: () => NOW,
    ...overrides
  };
}

function row(overrides: Partial<Row> = {}): Row {
  return { id: "w1", owner_id: "u1", checkin_enabled: true, last_checkin_at: null, ...overrides };
}

describe("composeCheckin", () => {
  it("states how each number changed against the week before", () => {
    const message = composeCheckin(stats());
    expect(message?.lines).toEqual([
      "Signups: 12 in the last 7 days, up from 5 the week before (40 total).",
      "Page views: 80 in the last 7 days, down from 100 the week before.",
      "Link clicks: 9 in the last 7 days, the same as the week before."
    ]);
    expect(message?.subject).toBe("Fezy weekly check-in: 12 signups, 80 page views");
    expect(message?.nextStep).toContain("make a carousel");
  });

  it("stays silent when nothing has been measured", () => {
    expect(composeCheckin(stats({ signups: null, views: null, clicks: null }))).toBeNull();
    expect(composeCheckin(stats({ signups: { ...zero, total: 0 }, views: zero, clicks: zero }))).toBeNull();
  });

  it("leaves out what it can't read instead of reporting zero", () => {
    const message = composeCheckin(stats({ signups: null }));
    expect(message?.lines.join(" ")).not.toContain("Signups");
    expect(message?.nextStep).toContain("waitlist");
  });

  it("names the source with the most signups", () => {
    const message = composeCheckin(
      stats({
        views: { last24h: 1, last7d: 80, prev7d: 40 },
        topSources: [
          { source: "instagram", views: 50, signups: 1 },
          { source: "reel", views: 20, signups: 4 }
        ]
      })
    );
    expect(message?.lines.at(-1)).toContain("\u201creel\u201d");
    expect(message?.nextStep).toContain("reel");
  });

  it("never repeats a source that could read as a link, markup or a sentence", () => {
    const message = composeCheckin(
      stats({
        topSources: [
          { source: "evil.com", views: 900, signups: 9 },
          { source: "<b>x</b>", views: 800, signups: 8 },
          { source: "click here now", views: 700, signups: 7 },
          { source: "direct", views: 600, signups: 6 }
        ]
      })
    );
    expect(message?.lines.join(" ")).not.toContain("Top source");
  });

  it("suggests sharing the link when nobody visited", () => {
    const message = composeCheckin(stats({ views: { last24h: 0, last7d: 0, prev7d: 30 } }));
    expect(message?.nextStep).toContain("https://bakery.vercel.app/?ref=instagram");
  });

  it("suggests a new headline when visitors didn't sign up", () => {
    const message = composeCheckin(stats({ signups: { ...zero, total: 40 } }));
    expect(message?.nextStep).toContain("headline");
  });
});

describe("renderCheckinEmail", () => {
  it("escapes the content and says how to turn it off", () => {
    const html = renderCheckinEmail(
      { subject: "s", lines: ["<img src=x>"], nextStep: "a & b" },
      "https://usemuse.dev/"
    );
    expect(html).toContain("&lt;img src=x&gt;");
    expect(html).not.toContain("<img");
    expect(html).toContain("a &amp; b");
    expect(html).toContain('href="https://usemuse.dev/dashboard/settings"');
  });
});

describe("runCheckinForWorkspace", () => {
  it("sends once, then not again within six days", async () => {
    const rows = [row()];
    const supabase = fakeSupabase(rows);
    const d = deps();

    expect(await runCheckinForWorkspace(supabase, { ...rows[0]! }, "https://app.test", d)).toBe("sent");
    expect(rows[0]!.last_checkin_at).toBe(NOW.toISOString());
    expect(await runCheckinForWorkspace(supabase, { ...rows[0]! }, "https://app.test", d)).toBe("too-soon");
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "u1@example.com" }));
  });

  it("does not double send when two runs read the same stale row", async () => {
    const rows = [row()];
    const supabase = fakeSupabase(rows);
    const d = deps();
    const stale = { ...rows[0]! };

    const outcomes = await Promise.all([
      runCheckinForWorkspace(supabase, stale, "https://app.test", d),
      runCheckinForWorkspace(supabase, stale, "https://app.test", d)
    ]);

    expect(outcomes.sort()).toEqual(["sent", "too-soon"]);
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("sends nothing to a workspace that turned it off after the list was read", async () => {
    const rows = [row({ checkin_enabled: false })];
    const d = deps();

    expect(await runCheckinForWorkspace(fakeSupabase(rows), { ...rows[0]! }, "https://app.test", d)).toBe("too-soon");
    expect(d.sendEmail).not.toHaveBeenCalled();
    expect(d.sendPush).not.toHaveBeenCalled();
  });

  it("gives the turn back when neither channel delivers", async () => {
    const previous = "2026-12-01T14:00:00.000Z";
    const rows = [row({ last_checkin_at: previous })];
    const d = deps({ sendEmail: vi.fn(async () => false) });

    expect(await runCheckinForWorkspace(fakeSupabase(rows), { ...rows[0]! }, "https://app.test", d)).toBe(
      "undeliverable"
    );
    expect(rows[0]!.last_checkin_at).toBe(previous);
  });

  it("still emails when push throws", async () => {
    const rows = [row()];
    const d = deps({
      sendPush: vi.fn(async () => {
        throw new Error("bad VAPID key");
      })
    });

    expect(await runCheckinForWorkspace(fakeSupabase(rows), { ...rows[0]! }, "https://app.test", d)).toBe("sent");
  });
});

describe("runCheckinSweep", () => {
  it("only includes opted-in workspaces, and one failure doesn't stop the rest", async () => {
    const rows = [row({ id: "bad" }), row({ id: "good", owner_id: "u2" }), row({ id: "off", checkin_enabled: false })];
    const d = deps({
      getStats: vi.fn(async (_client: SupabaseClient, id: string) => {
        if (id === "bad") throw new Error("database paused");
        return stats();
      })
    });

    const summary = await runCheckinSweep(fakeSupabase(rows), "https://app.test", d);

    expect(summary).toMatchObject({ workspaces: 2, sent: 1, failed: 1 });
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(rows[0]!.last_checkin_at).toBeNull();
  });

  it("does nothing when the migration hasn't been applied", async () => {
    const supabase = fakeSupabase([], {
      error: { code: "42703", message: "column workspaces.checkin_enabled does not exist" }
    });

    expect(await runCheckinSweep(supabase, "https://app.test", deps())).toMatchObject({ available: false, sent: 0 });
    expect(await readCheckinPreference(supabase, "w1")).toMatchObject({ available: false, enabled: false });
  });
});
