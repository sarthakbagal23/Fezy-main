import type { FindingStatus } from "@muse/shared";
import { NextResponse } from "next/server";
import { requireAuth } from "../../../lib/auth";
import { mapFindingRow, SEVERITY_RANK, type FindingRow } from "../../../lib/findings";
import { getSupabaseServiceClient } from "../../../lib/supabase";
import { requireWorkspaceForUser } from "../../../lib/workspaces";

/**
 * GET /api/findings
 *
 * Returns the workspace's open findings, most severe first, plus when the
 * monitor last checked in (for the "all clear" empty state).
 */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);

    const { data, error } = await supabase
      .from("findings")
      .select("*")
      .eq("workspace_id", workspace.id)
      .eq("status", "open");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const findings = (data as FindingRow[])
      .map(mapFindingRow)
      .sort((a, b) => {
        const bySeverity = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
        return bySeverity !== 0
          ? bySeverity
          : new Date(a.firstSeen).getTime() - new Date(b.firstSeen).getTime();
      });

    const { data: ws } = await supabase
      .from("workspaces")
      .select("guardian_last_checked_at, guardian_notify_severity")
      .eq("id", workspace.id)
      .maybeSingle<{ guardian_last_checked_at: string | null; guardian_notify_severity: string }>();

    return NextResponse.json({
      findings,
      workspaceId: workspace.id,
      lastCheckedAt: ws?.guardian_last_checked_at ?? null,
      notifySeverity: ws?.guardian_notify_severity ?? "critical"
    });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to load findings." }, { status: 500 });
  }
}

type PatchBody = {
  findingId?: string;
  status?: FindingStatus;
};

/**
 * PATCH /api/findings
 *
 * Updates a finding's status (used to dismiss). Scoped to the caller's
 * workspace so one user can't touch another's findings.
 */
export async function PATCH(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = (await request.json()) as PatchBody;

    if (!body.findingId) {
      return NextResponse.json({ error: "findingId is required." }, { status: 400 });
    }

    const allowed: FindingStatus[] = ["dismissed", "open", "resolved"];

    if (!body.status || !allowed.includes(body.status)) {
      return NextResponse.json(
        { error: "status must be 'dismissed', 'open', or 'resolved'." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServiceClient();
    const workspace = await requireWorkspaceForUser(supabase, user.id, request);

    // Resolving right after a successful one-tap fix keeps every client in sync
    // immediately, instead of waiting for the next monitor tick to confirm.
    const patch: Record<string, unknown> = { status: body.status };
    patch.resolved_at = body.status === "resolved" ? new Date().toISOString() : null;

    const { data, error } = await supabase
      .from("findings")
      .update(patch)
      .eq("id", body.findingId)
      .eq("workspace_id", workspace.id)
      .select("*")
      .maybeSingle<FindingRow>();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: "Finding not found." }, { status: 404 });
    }

    return NextResponse.json({ finding: mapFindingRow(data) });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to update finding." }, { status: 500 });
  }
}
