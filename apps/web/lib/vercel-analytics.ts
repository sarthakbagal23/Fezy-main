/**
 * Vercel Web Analytics, server-side.
 *
 * Only what the public API actually returns. The Visits dataset exposes
 * `pageviews` and `visitors` and nothing else — there is no bounce rate and no
 * live "active now" figure in the API, however prominently the Vercel dashboard
 * shows them. See https://vercel.com/docs/analytics/web-analytics-api.
 *
 * The token never leaves the server.
 */

const API = "https://api.vercel.com";

/**
 * Vercel's own docs use this context-resolving link when the team and project
 * aren't known ahead of time. Used as the fallback if we can't name them.
 */
const GENERIC_ANALYTICS_LINK =
  "https://vercel.com/d?to=%2F%5Bteam%5D%2F%5Bproject%5D%2Fanalytics&title=Go+to+Analytics";

export type VercelAnalyticsCredentials = {
  token: string;
  projectId: string;
  teamId?: string;
};

export type TrendPoint = { date: string; pageviews: number; visitors: number };
export type Breakdown = { label: string; pageviews: number; visitors: number };

export type AnalyticsSummary = {
  enabled: boolean;
  dashboardUrl: string;
  /** Reason analytics couldn't be read, when enabled is false. */
  detail?: string;
  /** Totals across all recorded data (the count endpoint has no time window). */
  allTime?: { pageviews: number; visitors: number };
  since?: string;
  until?: string;
  trend?: TrendPoint[];
  topPages?: Breakdown[];
  topReferrers?: Breakdown[];
  topCountries?: Breakdown[];
};

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

async function vercelGet<T>(
  path: string,
  creds: VercelAnalyticsCredentials,
  params: Record<string, string> = {}
): Promise<T> {
  const url = new URL(`${API}${path}`);
  url.searchParams.set("projectId", creds.projectId);
  // Personal-account projects must omit teamId entirely.
  if (creds.teamId) url.searchParams.set("teamId", creds.teamId);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${creds.token}` },
    cache: "no-store"
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    let detail = body.slice(0, 200);
    try {
      detail = (JSON.parse(body) as { error?: { message?: string } }).error?.message ?? detail;
    } catch {
      /* raw */
    }
    throw new Error(`${response.status} ${detail}`);
  }

  return (await response.json()) as T;
}

/** Deep link to this project's Analytics tab, so the user can switch it on. */
export async function analyticsDashboardUrl(
  creds: VercelAnalyticsCredentials
): Promise<string> {
  try {
    const project = await vercelGet<{ name?: string }>(
      `/v9/projects/${creds.projectId}`,
      creds
    );

    // The URL is /<owner>/<project>/analytics, where owner is a team slug or,
    // for personal projects, the username.
    let owner: string | undefined;

    if (creds.teamId) {
      const team = await vercelGet<{ slug?: string }>(`/v2/teams/${creds.teamId}`, creds);
      owner = team.slug;
    } else {
      const me = await vercelGet<{ user?: { username?: string } }>(`/v2/user`, creds);
      owner = me.user?.username;
    }

    if (owner && project.name) {
      return `https://vercel.com/${owner}/${encodeURIComponent(project.name)}/analytics`;
    }
  } catch {
    /* fall through */
  }

  return GENERIC_ANALYTICS_LINK;
}

type AggregateRow = Record<string, unknown> & { pageviews?: number; visitors?: number };

function toBreakdown(rows: AggregateRow[], key: string): Breakdown[] {
  return rows
    .map((row) => ({
      label: String(row[key] ?? "").trim() || "Direct",
      pageviews: Number(row.pageviews ?? 0),
      visitors: Number(row.visitors ?? 0)
    }))
    .filter((row) => row.pageviews > 0 || row.visitors > 0);
}

/**
 * Reads the project's analytics.
 *
 * `enabled: false` covers both "not switched on" and "we couldn't read it" —
 * the remedy the UI offers (open the Analytics tab on Vercel) is the same
 * either way, and guessing between them would be inventing information.
 */
export async function fetchAnalytics(
  creds: VercelAnalyticsCredentials,
  days = 7
): Promise<AnalyticsSummary> {
  const dashboardUrl = await analyticsDashboardUrl(creds);

  const until = new Date();
  const since = new Date(until.getTime() - days * 24 * 60 * 60 * 1000);
  const window = { since: isoDate(since), until: isoDate(until) };

  // The count endpoint is the cheapest probe for whether analytics is on: if
  // it answers, the project is reporting.
  let allTime: { pageviews: number; visitors: number };

  try {
    const counted = await vercelGet<{ data?: { pageviews?: number; visitors?: number } }>(
      "/v1/query/web-analytics/visits/count",
      creds
    );

    allTime = {
      pageviews: Number(counted.data?.pageviews ?? 0),
      visitors: Number(counted.data?.visitors ?? 0)
    };
  } catch (error) {
    return {
      enabled: false,
      dashboardUrl,
      detail: error instanceof Error ? error.message : "Analytics is not available."
    };
  }

  // Breakdowns are best-effort: a failure in one shouldn't blank the panel.
  const aggregate = async (by: string, limit = 5): Promise<AggregateRow[]> => {
    try {
      const result = await vercelGet<{ data?: AggregateRow[] }>(
        "/v1/query/web-analytics/visits/aggregate",
        creds,
        { ...window, by, limit: String(limit) }
      );
      return result.data ?? [];
    } catch {
      return [];
    }
  };

  const [daily, pages, referrers, countries] = await Promise.all([
    aggregate("day", 31),
    aggregate("route"),
    aggregate("referrerHostname"),
    aggregate("country")
  ]);

  return {
    enabled: true,
    dashboardUrl,
    allTime,
    ...window,
    trend: daily.map((row) => ({
      date: String(row.timestamp ?? ""),
      pageviews: Number(row.pageviews ?? 0),
      visitors: Number(row.visitors ?? 0)
    })),
    topPages: toBreakdown(pages, "route"),
    topReferrers: toBreakdown(referrers, "referrerHostname"),
    topCountries: toBreakdown(countries, "country")
  };
}
