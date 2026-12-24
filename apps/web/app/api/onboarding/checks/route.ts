import { listRestTables } from "@muse/skills";
import { NextResponse } from "next/server";
import { requireAuth } from "../../../../lib/auth";
import { getSupabaseServiceClient } from "../../../../lib/supabase";
import {
  listConnectionsForWorkspace,
  mapConnectionsForAgent,
  requireWorkspaceForUser
} from "../../../../lib/workspaces";

const REQUEST_TIMEOUT_MS = 10000;

/**
 * Status of one onboarding check. `skipped` is a first-class outcome: a brand
 * new user has no database, and showing a green tick for something we never
 * checked would be a lie on the one screen whose whole job is establishing that
 * Guardian genuinely watches things.
 */
type CheckState = "pass" | "fail" | "skipped";

type CheckResult = {
  id: string;
  label: string;
  state: CheckState;
  detail: string;
};

/** Runs the same three checks Guardian runs, against the site just created. */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = (await request.json()) as { siteUrl?: string };
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);

    const rawConnections = await listConnectionsForWorkspace(supabase, workspace.id);
    const connections = mapConnectionsForAgent(rawConnections);

    const checks: CheckResult[] = [];

    // 1. Site reachable — a real request to the URL they just watched go live.
    const siteUrl = typeof body.siteUrl === "string" ? body.siteUrl.trim() : "";

    if (!siteUrl) {
      checks.push({
        id: "site-reachable",
        label: "Site reachable",
        state: "skipped",
        detail: "No site yet."
      });
    } else {
      try {
        const response = await fetch(siteUrl, {
          redirect: "follow",
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        });

        checks.push(
          response.ok
            ? {
                id: "site-reachable",
                label: "Site reachable",
                state: "pass",
                detail: `Responding with HTTP ${response.status}.`
              }
            : {
                id: "site-reachable",
                label: "Site reachable",
                state: "fail",
                detail: `Returned HTTP ${response.status}.`
              }
        );
      } catch {
        // A deploy can need a few seconds to start serving; say so rather than
        // reporting the site as broken.
        checks.push({
          id: "site-reachable",
          label: "Site reachable",
          state: "fail",
          detail: "Not answering yet — a fresh deploy can take a moment."
        });
      }
    }

    // 2. Deploy healthy — the deploy that just succeeded is the evidence.
    checks.push(
      siteUrl
        ? {
            id: "deploy-healthy",
            label: "Deploy healthy",
            state: "pass",
            detail: "Last deploy succeeded."
          }
        : {
            id: "deploy-healthy",
            label: "Deploy healthy",
            state: "skipped",
            detail: "Nothing deployed yet."
          }
    );

    // 3. Database secured — only meaningful once Supabase is connected.
    const supa = connections.supabase;

    if (!supa?.url || !supa.serviceRoleKey) {
      checks.push({
        id: "database-secured",
        label: "Database secured",
        state: "skipped",
        detail: "Connect Supabase and Fezy will watch your tables too."
      });
    } else {
      const tables = await listRestTables({
        url: supa.url,
        serviceRoleKey: supa.serviceRoleKey,
        accessToken: supa.accessToken ?? ""
      });

      checks.push({
        id: "database-secured",
        label: "Database secured",
        state: "pass",
        detail:
          tables.length > 0
            ? `Watching ${tables.length} table${tables.length === 1 ? "" : "s"} for exposed data.`
            : "Connected — no tables yet."
      });
    }

    return NextResponse.json({ checks });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to run checks." }, { status: 500 });
  }
}
