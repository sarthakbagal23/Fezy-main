/**
 * Server-side Guardian: runs the health checks for every workspace and
 * reconciles the results into the `findings` table.
 *
 * Invoked by /api/cron/guardian (a GitHub Actions pinger every ~5 minutes,
 * with a daily Vercel cron as backstop). Runs 24/7 regardless of whether any
 * user machine is awake — connections are decrypted in memory per sweep, used,
 * and discarded.
 */

import type { FindingSeverity, MonitorFinding } from "@muse/shared";
import { loadChecks } from "@muse/skills";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendEmail } from "./email";
import { meetsSeverityThreshold, planReconciliation, type ExistingFinding } from "./findings";
import { sendPushToWorkspace } from "./push";
import { listSites } from "./sites";
import {
  ensureFreshSupabaseToken,
  type SupabaseConnectionConfig
} from "./supabase-connection";
import { listConnectionsForWorkspace, mapConnectionsForAgent } from "./workspaces";

const EMAIL_THROTTLE_MS = 15 * 60 * 1000;

type ExistingRow = {
  id: string;
  check_id: string;
  resource: string;
  status: "open" | "resolved" | "dismissed";
};

export type WorkspaceSweepResult = {
  workspaceId: string;
  findings: number;
  newlyOpen: number;
  checksRun: number;
  error?: string;
};

/**
 * Constant-time-ish comparison of the cron bearer token. Returns false when
 * CRON_SECRET isn't configured — the endpoint stays closed by default.
 */
export function isAuthorizedCronRequest(request: Request): boolean {
  // Trimmed: a trailing newline from pasting the value into Vercel or GitHub
  // is otherwise an invisible, permanent 401.
  const secret = process.env.CRON_SECRET?.trim();

  if (!secret) {
    // The single most common cause: env vars only apply to deployments created
    // AFTER they are set, so adding CRON_SECRET without redeploying 401s
    // every caller, no matter how correct their token is.
    console.error(
      "Guardian cron: CRON_SECRET is not set in this deployment. " +
        "Set it in Vercel and redeploy — env vars do not apply retroactively."
    );
    return false;
  }

  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";

  if (!token) {
    console.warn("Guardian cron: request had no Bearer token.");
    return false;
  }

  // Lengths only — never the values. Enough to spot a whitespace/paste error.
  if (token.length !== secret.length) {
    console.warn(
      `Guardian cron: token length mismatch (received ${token.length}, expected ${secret.length}). ` +
        "The GitHub secret and Vercel's CRON_SECRET are different values."
    );
    return false;
  }

  let mismatch = 0;
  for (let i = 0; i < secret.length; i += 1) {
    mismatch |= token.charCodeAt(i) ^ secret.charCodeAt(i);
  }

  if (mismatch !== 0) {
    console.warn(
      "Guardian cron: token is the right length but does not match CRON_SECRET."
    );
  }

  return mismatch === 0;
}

/** Runs every check for one workspace and reconciles the findings. */
export async function runGuardianForWorkspace(
  supabase: SupabaseClient,
  workspaceId: string,
  appUrl: string
): Promise<WorkspaceSweepResult> {
  // Resolve + decrypt connections, refreshing Supabase's OAuth token.
  const rawConnections = await listConnectionsForWorkspace(supabase, workspaceId);
  const supabaseConnection = rawConnections.find((c) => c.provider === "supabase");

  if (supabaseConnection) {
    try {
      const { config } = await ensureFreshSupabaseToken(
        supabase,
        workspaceId,
        supabaseConnection.config as SupabaseConnectionConfig
      );
      supabaseConnection.config = config;
    } catch (refreshError) {
      console.error(
        `Guardian: token refresh failed for workspace ${workspaceId}:`,
        refreshError instanceof Error ? refreshError.message : refreshError
      );
    }
  }

  const connections = mapConnectionsForAgent(rawConnections);

  // Sites Muse built live outside the connections model — each is its own Vercel
  // project — so they're passed as context for the availability checks.
  const sites = (await listSites(supabase, workspaceId))
    .filter((site) => site.siteUrl)
    .map((site) => ({ title: site.title, repo: site.repo, siteUrl: site.siteUrl as string }));

  const findings: MonitorFinding[] = [];
  const checkedIds: string[] = [];

  for (const check of loadChecks()) {
    try {
      findings.push(...(await check.run(connections, { sites })));
      // Only a check that completed may auto-resolve its stale findings.
      checkedIds.push(check.id);
    } catch (error) {
      console.error(
        `Guardian: check "${check.id}" failed for workspace ${workspaceId}:`,
        error instanceof Error ? error.message : error
      );
    }
  }

  const newlyOpen = await reconcileFindings(supabase, workspaceId, findings, checkedIds);

  if (newlyOpen.length > 0) {
    await notifyWorkspace(supabase, workspaceId, newlyOpen, appUrl);
  }

  return {
    workspaceId,
    findings: findings.length,
    newlyOpen: newlyOpen.length,
    checksRun: checkedIds.length
  };
}

/** Sweeps every workspace that has at least one connection or Muse-built site. */
export async function runGuardianSweep(
  supabase: SupabaseClient,
  appUrl: string
): Promise<WorkspaceSweepResult[]> {
  const { data, error } = await supabase.from("connections").select("workspace_id");

  if (error) {
    throw new Error(`Guardian: failed to list workspaces: ${error.message}`);
  }

  // A user who finished onboarding may have built a site and connected nothing.
  // Keying the sweep on connections alone would leave that site — the only thing
  // they've seen Guardian promise to watch — permanently unchecked.
  let siteWorkspaceIds: string[] = [];

  try {
    const { data: siteRows } = await supabase.from("sites").select("workspace_id");
    siteWorkspaceIds = (siteRows ?? []).map((row) => row.workspace_id as string);
  } catch {
    // Migration not applied yet — connections-only sweep still works.
  }

  const workspaceIds = [
    ...new Set([
      ...(data ?? []).map((row) => row.workspace_id as string),
      ...siteWorkspaceIds
    ])
  ];
  const results: WorkspaceSweepResult[] = [];

  // Sequential on purpose: bounded memory/API pressure, and one bad workspace
  // can't sink the sweep. Revisit with a fan-out queue at real user counts.
  for (const workspaceId of workspaceIds) {
    try {
      results.push(await runGuardianForWorkspace(supabase, workspaceId, appUrl));
    } catch (error) {
      const message = error instanceof Error ? error.message : "sweep failed";
      // Log it: a swallowed per-workspace failure otherwise returns HTTP 200
      // and looks perfectly healthy in the platform logs.
      console.error(`Guardian: workspace ${workspaceId} failed:`, message);
      results.push({
        workspaceId,
        findings: 0,
        newlyOpen: 0,
        checksRun: 0,
        error: message
      });
    }
  }

  return results;
}

/**
 * Reconciles a full check snapshot into the findings table. Returns the
 * findings that newly transitioned to open (the ones worth notifying about).
 */
export async function reconcileFindings(
  supabase: SupabaseClient,
  workspaceId: string,
  reported: MonitorFinding[],
  checkedIds: string[]
): Promise<MonitorFinding[]> {
  const { data: existingRows, error: existingError } = await supabase
    .from("findings")
    .select("id, check_id, resource, status")
    .eq("workspace_id", workspaceId);

  if (existingError) {
    throw new Error(existingError.message);
  }

  const nowIso = new Date().toISOString();

  // Record the sweep — even a zero-finding one — for the "last checked" UI.
  const { error: stampError } = await supabase
    .from("workspaces")
    .update({ guardian_last_checked_at: nowIso })
    .eq("id", workspaceId);

  // supabase-js returns errors rather than throwing, so an unchecked write
  // fails completely silently (e.g. a migration that was never applied).
  if (stampError) {
    console.error(
      `Guardian: could not update guardian_last_checked_at for ${workspaceId}:`,
      stampError.message
    );
  }

  const existing: ExistingFinding[] = ((existingRows ?? []) as ExistingRow[]).map((row) => ({
    id: row.id,
    checkId: row.check_id,
    resource: row.resource,
    status: row.status
  }));

  const { actions, newlyOpen } = planReconciliation(existing, reported, checkedIds);

  // Any write failure here is reported — a silently-dropped insert is exactly
  // how a finding "never appears" with no error anywhere.
  const writeErrors: string[] = [];

  for (const action of actions) {
    if (action.type === "resolve") {
      const { error } = await supabase
        .from("findings")
        .update({ status: "resolved", resolved_at: nowIso })
        .eq("id", action.id);
      if (error) writeErrors.push(`resolve ${action.id}: ${error.message}`);
      continue;
    }

    const f = action.finding;
    const commonFields = {
      severity: f.severity,
      title: f.title,
      detail: f.detail,
      remediation: f.remediation ?? null,
      last_seen: nowIso
    };

    if (action.type === "insert") {
      const { error } = await supabase.from("findings").insert({
        workspace_id: workspaceId,
        check_id: f.checkId,
        resource: f.resource,
        status: "open",
        first_seen: nowIso,
        ...commonFields
      });
      if (error) writeErrors.push(`insert ${f.checkId}/${f.resource}: ${error.message}`);
    } else if (action.type === "reopen") {
      // Reappeared after being resolved — treat as a fresh occurrence.
      const { error } = await supabase
        .from("findings")
        .update({ ...commonFields, status: "open", first_seen: nowIso, resolved_at: null })
        .eq("id", action.id);
      if (error) writeErrors.push(`reopen ${action.id}: ${error.message}`);
    } else {
      // refresh: open → update fields; dismissed → update fields, stays dismissed.
      const { error } = await supabase.from("findings").update(commonFields).eq("id", action.id);
      if (error) writeErrors.push(`refresh ${action.id}: ${error.message}`);
    }
  }

  if (writeErrors.length > 0) {
    // Surface as a workspace-level failure so the sweep response shows it.
    throw new Error(`findings write failed — ${writeErrors.join("; ")}`);
  }

  return newlyOpen;
}

/**
 * Notifies the workspace owner about newly-open findings that meet their
 * severity threshold. Push is best-effort and unthrottled; email is a fallback,
 * throttled to one message per workspace per 15 minutes.
 */
async function notifyWorkspace(
  supabase: SupabaseClient,
  workspaceId: string,
  newlyOpen: MonitorFinding[],
  appUrl: string
): Promise<void> {
  const { data: workspace } = await supabase
    .from("workspaces")
    .select("owner_id, guardian_notify_severity, guardian_last_email_at")
    .eq("id", workspaceId)
    .maybeSingle<{
      owner_id: string;
      guardian_notify_severity: FindingSeverity;
      guardian_last_email_at: string | null;
    }>();

  if (!workspace) {
    return;
  }

  const threshold = workspace.guardian_notify_severity ?? "critical";
  const eligible = newlyOpen.filter((f) => meetsSeverityThreshold(f.severity, threshold));

  if (eligible.length === 0) {
    return;
  }

  const updatesUrl = `${appUrl.replace(/\/+$/, "")}/dashboard/updates`;

  const single = eligible.length === 1 ? eligible[0] : null;
  const pushTitle = single ? single.title : `${eligible.length} new issues need attention`;
  const pushBody = single ? single.detail : eligible.map((f) => `• ${f.title}`).join("\n");

  await sendPushToWorkspace(supabase, workspaceId, {
    title: pushTitle,
    body: pushBody,
    url: updatesUrl,
    tag: "guardian"
  });

  // Email fallback — throttled per workspace.
  const lastEmail = workspace.guardian_last_email_at
    ? new Date(workspace.guardian_last_email_at).getTime()
    : 0;

  if (Date.now() - lastEmail < EMAIL_THROTTLE_MS) {
    return;
  }

  const { data: ownerData } = await supabase.auth.admin.getUserById(workspace.owner_id);
  const email = ownerData?.user?.email;

  if (!email) {
    return;
  }

  const items = eligible
    .map((f) => `<li><strong>${escapeHtml(f.title)}</strong><br/>${escapeHtml(f.detail)}</li>`)
    .join("");

  const sent = await sendEmail({
    to: email,
    subject: single
      ? `Fezy: ${single.title}`
      : `Fezy: ${eligible.length} new updates`,
    html:
      `<p>Fezy found ${eligible.length} thing${eligible.length === 1 ? "" : "s"} to look at ` +
      `in your workspace:</p><ul>${items}</ul>` +
      `<p><a href="${updatesUrl}">Open your updates</a> to review and fix.</p>`
  });

  if (sent) {
    await supabase
      .from("workspaces")
      .update({ guardian_last_email_at: new Date().toISOString() })
      .eq("id", workspaceId);
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
