/**
 * Sites Muse built, stored in `public.sites`
 * (migration 20260810120000_add_sites_and_onboarding_state.sql).
 *
 * Recording a site is what lets Guardian watch it: the availability checks key
 * off a Vercel project id, and a Site-Launcher deploy creates a *new* project
 * that the workspace's Vercel connection knows nothing about.
 *
 * Reads and writes fail open. If the migration hasn't been applied, listing
 * returns nothing and recording is a no-op — a site the user just watched go
 * live must never be undone by a missing column. Deletion is the exception: a
 * delete that quietly did nothing would leave Guardian pinging a site the user
 * believes they removed, so it reports failure instead.
 */

import type { SupabaseClient } from "@supabase/supabase-js";

export type Site = {
  id: string;
  title: string;
  repo: string;
  repoUrl: string | null;
  siteUrl: string | null;
  vercelProjectId: string | null;
  createdAt: string;
};

type SiteRow = {
  id: string;
  title: string;
  repo: string;
  repo_url: string | null;
  site_url: string | null;
  vercel_project_id: string | null;
  created_at: string;
};

function mapSiteRow(row: SiteRow): Site {
  return {
    id: row.id,
    title: row.title,
    repo: row.repo,
    repoUrl: row.repo_url,
    siteUrl: row.site_url,
    vercelProjectId: row.vercel_project_id,
    createdAt: row.created_at
  };
}

export type RecordSiteInput = {
  title: string;
  idea?: string | null;
  repo: string;
  repoUrl?: string | null;
  siteUrl?: string | null;
  vercelProjectId?: string | null;
};

/**
 * Upserts a site by (workspace, repo) so re-running a build over the same repo
 * updates the URL instead of duplicating the row.
 */
export async function recordSite(
  supabase: SupabaseClient,
  workspaceId: string,
  input: RecordSiteInput
): Promise<Site | null> {
  try {
    const { data, error } = await supabase
      .from("sites")
      .upsert(
        {
          workspace_id: workspaceId,
          title: input.title,
          idea: input.idea ?? null,
          repo: input.repo,
          repo_url: input.repoUrl ?? null,
          site_url: input.siteUrl ?? null,
          vercel_project_id: input.vercelProjectId ?? null
        },
        { onConflict: "workspace_id,repo" }
      )
      .select("*")
      .maybeSingle<SiteRow>();

    if (error || !data) {
      if (error) console.error("Failed to record site:", error.message);
      return null;
    }

    return mapSiteRow(data);
  } catch (error) {
    console.error("Failed to record site:", error);
    return null;
  }
}

export async function listSites(
  supabase: SupabaseClient,
  workspaceId: string
): Promise<Site[]> {
  try {
    const { data, error } = await supabase
      .from("sites")
      .select("*")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false });

    if (error || !data) return [];

    return (data as SiteRow[]).map(mapSiteRow);
  } catch {
    return [];
  }
}

/**
 * Stops tracking a site: removes the row and clears the findings it produced.
 *
 * Deleting the row is what ends monitoring — `muse-site-down` only pings sites
 * listed here. The findings go with it because they key off the repo (see
 * checks/muse-site-down.ts), and a site deleted because its repo no longer
 * exists would otherwise sit in Guardian as an unfixable 404 until the next
 * sweep reconciled it away.
 *
 * Returns null when nothing matched — already deleted, or another workspace's
 * site id.
 */
export async function deleteSite(
  supabase: SupabaseClient,
  workspaceId: string,
  siteId: string
): Promise<Site | null> {
  const { data, error } = await supabase
    .from("sites")
    .delete()
    .eq("id", siteId)
    .eq("workspace_id", workspaceId)
    .select("*")
    .maybeSingle<SiteRow>();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    return null;
  }

  const site = mapSiteRow(data);

  const { error: findingsError } = await supabase
    .from("findings")
    .delete()
    .eq("workspace_id", workspaceId)
    .eq("check_id", "muse-site-down")
    .eq("resource", site.repo);

  // Non-fatal: the site is already gone, so the next sweep resolves any
  // findings left behind. Worth logging — silently stale findings look like
  // the delete didn't work.
  if (findingsError) {
    console.error("Failed to clear findings for deleted site:", findingsError.message);
  }

  return site;
}
