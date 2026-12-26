/**
 * The numbers behind "how many signups?": shared by the chat, the dashboard
 * and the weekly check-in. Also the rules for what a published site may report.
 */
import { listRestTables } from "@muse/skills";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { listSites } from "./sites";
import { listConnectionsForWorkspace, mapConnectionsForAgent } from "./workspaces";

export type Windowed = { last24h: number; last7d: number; prev7d: number };

export type SourceCount = { source: string; views: number; signups: number };

export type WorkspaceStats = {
  /** Live sites that report visits. */
  trackedSites: number;
  /** Null when no waitlist can be read. */
  signups: (Windowed & { total: number }) | null;
  /** Null when no site reports visits. */
  views: Windowed | null;
  clicks: Windowed | null;
  /** Last 7 days, busiest first. */
  topSources: SourceCount[];
  /** Live sites that report visits, for share links. */
  sites: { title: string; url: string }[];
  /** Live sites published before tracking, which count nothing until republished. */
  untrackedSites?: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** Rows read to work out sources. Totals are exact counts and aren't affected. */
const SOURCE_PAGE = 1000;
const SOURCE_PAGES = 5;

/* ── What a published site reports ──────────────────────────────────────── */

export type CollectedEvent = {
  key: string;
  kind: "view" | "click" | "signup";
  source: string | null;
  target: string | null;
};

export const MAX_EVENT_BYTES = 2048;
/** Per site. Anyone can read a site's key off its page, so this bounds what a prankster can write. */
export const EVENTS_PER_MINUTE = 120;
export const EVENTS_PER_DAY = 10_000;

function clickTarget(value: unknown): string | null {
  if (value === "email" || value === "phone") return value;
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    // No query, fragment or credentials: that's where personal details hide.
    return `${url.origin}${url.pathname}`.slice(0, 200);
  } catch {
    return null;
  }
}

/** Reads one reported event. Null for anything that isn't exactly what the tracker sends. */
export function parseCollected(body: string): CollectedEvent | null {
  if (body.length > MAX_EVENT_BYTES) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(body) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;

  const { key, kind } = raw;
  if (typeof key !== "string" || !/^[a-f0-9]{24}$/.test(key)) return null;
  if (kind !== "view" && kind !== "click" && kind !== "signup") return null;

  const source = typeof raw.source === "string" && /^[a-z0-9._-]{1,40}$/.test(raw.source) ? raw.source : null;
  return { key, kind, source, target: kind === "click" ? clickTarget(raw.target) : null };
}

/** Saves an event for the site that owns its key, unless that site is over its limit. */
export async function recordSiteEvent(supabase: SupabaseClient, event: CollectedEvent): Promise<boolean> {
  const { data: site } = await supabase
    .from("sites")
    .select("id")
    .eq("tracking_key", event.key)
    .maybeSingle<{ id: string }>();
  if (!site) return false;

  const since = (ms: number) =>
    supabase
      .from("site_events")
      .select("id", { count: "exact", head: true })
      .eq("site_id", site.id)
      .gte("created_at", new Date(Date.now() - ms).toISOString());

  const [minute, day] = await Promise.all([since(60_000), since(DAY_MS)]);
  if (minute.error || day.error) return false;
  if ((minute.count ?? 0) >= EVENTS_PER_MINUTE || (day.count ?? 0) >= EVENTS_PER_DAY) return false;

  const { error } = await supabase
    .from("site_events")
    .insert({ site_id: site.id, kind: event.kind, source: event.source, target: event.target });
  if (error) console.error("Failed to record site event:", error.message);
  return !error;
}

/* ── Reading the numbers back ───────────────────────────────────────────── */

type Counting = PromiseLike<{ count: number | null; error: unknown }> & {
  gte(column: string, value: string): Counting;
  lt(column: string, value: string): Counting;
};

/** Exact counts for the last day, week and the week before. Null if any of them can't be read. */
async function windows(query: () => Counting): Promise<Windowed | null> {
  const ago = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString();
  const results = await Promise.all([
    query().gte("created_at", ago(1)),
    query().gte("created_at", ago(7)),
    query().gte("created_at", ago(14)).lt("created_at", ago(7))
  ]);
  if (results.some((result) => result.error || result.count === null)) return null;
  const [last24h, last7d, prev7d] = results.map((result) => result.count as number);
  return { last24h, last7d, prev7d };
}

const WAITLIST_NAME = /wait_?list|sign_?ups?/i;

/** Counted from the user's own waitlist table, so it's right even for sites that don't report visits. */
async function readSignups(supabase: SupabaseClient, workspaceId: string): Promise<WorkspaceStats["signups"]> {
  const connection = mapConnectionsForAgent(await listConnectionsForWorkspace(supabase, workspaceId)).supabase;
  if (!connection?.url || !connection.serviceRoleKey) return null;

  const client = createClient(connection.url, connection.serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    // A paused or slow project shouldn't hang the answer.
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(8000) }) }
  });

  // A real request, not a HEAD: a HEAD can't say why it failed.
  const probe = (table: string) => client.from(table).select("created_at", { count: "exact" }).limit(1);

  let table = "waitlist";
  let first = await probe(table);
  if (first.error) {
    const likely = (
      await listRestTables({ url: connection.url, serviceRoleKey: connection.serviceRoleKey, accessToken: "" })
    ).filter((name) => WAITLIST_NAME.test(name));
    // Two candidates would mean guessing which one is the waitlist.
    if (likely.length !== 1) return null;
    table = likely[0];
    first = await probe(table);
  }
  if (first.error || first.count === null) return null;

  const recent = await windows(
    () => client.from(table).select("*", { count: "exact", head: true }) as unknown as Counting
  );
  return recent ? { total: first.count, ...recent } : null;
}

async function readSources(supabase: SupabaseClient, siteIds: string[]): Promise<SourceCount[]> {
  const from = new Date(Date.now() - 7 * DAY_MS).toISOString();
  const totals = new Map<string, SourceCount>();

  for (let page = 0; page < SOURCE_PAGES; page += 1) {
    const { data, error } = await supabase
      .from("site_events")
      .select("kind, source")
      .in("site_id", siteIds)
      .in("kind", ["view", "signup"])
      .gte("created_at", from)
      .order("created_at", { ascending: false })
      .range(page * SOURCE_PAGE, (page + 1) * SOURCE_PAGE - 1);
    if (error || !data) break;

    for (const row of data as { kind: string; source: string | null }[]) {
      const source = row.source || "direct";
      const entry = totals.get(source) ?? { source, views: 0, signups: 0 };
      if (row.kind === "view") entry.views += 1;
      else entry.signups += 1;
      totals.set(source, entry);
    }
    if (data.length < SOURCE_PAGE) break;
  }

  return [...totals.values()].sort((a, b) => b.views - a.views || b.signups - a.signups).slice(0, 5);
}

type Traffic = Pick<WorkspaceStats, "trackedSites" | "views" | "clicks" | "topSources" | "sites" | "untrackedSites">;

async function readTraffic(supabase: SupabaseClient, workspaceId: string): Promise<Traffic> {
  const live = (await listSites(supabase, workspaceId)).filter((site) => site.siteUrl);
  const none: Traffic = { trackedSites: 0, views: null, clicks: null, topSources: [], sites: [], untrackedSites: live.length };

  // Errors here usually mean the growth migration hasn't been applied.
  const { data, error } = await supabase.from("sites").select("id, tracking_key").eq("workspace_id", workspaceId);
  if (error || !data) return none;

  const keyed = new Set((data as { id: string; tracking_key: string | null }[]).filter((row) => row.tracking_key).map((row) => row.id));
  const tracked = live.filter((site) => keyed.has(site.id));
  if (tracked.length === 0) return none;

  const ids = tracked.map((site) => site.id);
  const probe = await supabase.from("site_events").select("id").in("site_id", ids).limit(1);
  if (probe.error) return none;

  const count = (kind: string) => () =>
    supabase.from("site_events").select("id", { count: "exact", head: true }).in("site_id", ids).eq("kind", kind) as unknown as Counting;
  const [views, clicks, topSources] = await Promise.all([
    windows(count("view")),
    windows(count("click")),
    readSources(supabase, ids)
  ]);

  return {
    trackedSites: tracked.length,
    views,
    clicks,
    topSources,
    sites: tracked.map((site) => ({ title: site.title, url: site.siteUrl as string })),
    untrackedSites: live.length - tracked.length
  };
}

export async function getWorkspaceStats(supabase: SupabaseClient, workspaceId: string): Promise<WorkspaceStats> {
  const [signups, traffic] = await Promise.all([
    readSignups(supabase, workspaceId).catch((error: unknown) => {
      console.error("Couldn't read signups:", error instanceof Error ? error.message : error);
      return null;
    }),
    readTraffic(supabase, workspaceId).catch((error: unknown): Traffic => {
      console.error("Couldn't read site traffic:", error instanceof Error ? error.message : error);
      return { trackedSites: 0, views: null, clicks: null, topSources: [], sites: [] };
    })
  ]);
  return { signups, ...traffic };
}

/** Where published sites report visits, or null when the app has no public URL. */
export function trackingEndpoint(appUrl: string | undefined): string | null {
  if (!appUrl) return null;
  try {
    const url = new URL(appUrl.trim());
    // A published site can't reach someone's laptop, and browsers block http from https.
    if (url.protocol !== "https:" || url.hostname === "localhost" || url.hostname === "127.0.0.1") return null;
    return `${url.origin}/api/collect`;
  } catch {
    return null;
  }
}

export async function saveTrackingKey(
  supabase: SupabaseClient,
  workspaceId: string,
  repo: string,
  key: string
): Promise<void> {
  try {
    const { error } = await supabase
      .from("sites")
      .update({ tracking_key: key })
      .eq("workspace_id", workspaceId)
      .eq("repo", repo);
    if (error) console.error("Failed to save tracking key:", error.message);
  } catch (error) {
    console.error("Failed to save tracking key:", error);
  }
}
