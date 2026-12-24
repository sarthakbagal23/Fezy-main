import type { MonitorFinding } from "@muse/shared";
import { mgmtQuery } from "../skills/database-guardian.js";
import type { Check } from "./types.js";

type PolicyRow = {
  tablename: string;
  policyname: string;
  cmd: string;
  roles: string;
};

/**
 * Flags RLS policies whose USING clause is literally `true` — i.e. the policy
 * matches every row. RLS is enabled, so the table *looks* protected, but the
 * policy grants blanket access. This is the classic false sense of security.
 *
 * Warning rather than critical: a wide-open policy is occasionally intentional
 * for genuinely public data, and we can't tell the difference from here.
 * No auto-remediation — rewriting someone's access policy blind is dangerous.
 */
export const permissiveRlsPolicyCheck: Check = {
  id: "permissive-rls-policy",
  skill: "database-guardian",
  severity: "warning",

  async run(connections): Promise<MonitorFinding[]> {
    const supabase = connections.supabase;

    if (!supabase?.url || !supabase.serviceRoleKey || !supabase.accessToken) {
      return [];
    }

    const rows = await mgmtQuery<PolicyRow>(
      {
        url: supabase.url,
        serviceRoleKey: supabase.serviceRoleKey,
        accessToken: supabase.accessToken
      },
      // `qual` is the USING clause, which governs which rows are *readable*
      // or modifiable. An INSERT-only policy has no USING clause at all (its
      // expression lives in with_check), so it is already excluded — but the
      // cmd filter states that intent explicitly: a write-only policy such as
      // a public waitlist's "anon insert only" is correct by design and must
      // never be reported as a misconfiguration.
      `
        SELECT tablename, policyname, cmd, roles::text AS roles
        FROM pg_policies
        WHERE schemaname = 'public'
          AND qual = 'true'
          AND cmd <> 'INSERT'
        ORDER BY tablename, policyname;
      `
    );

    return rows.map((row) => ({
      checkId: "permissive-rls-policy",
      severity: "warning" as const,
      title: `Policy \`${row.policyname}\` on \`${row.tablename}\` matches every row`,
      detail:
        `The ${row.cmd} policy "${row.policyname}" on public.${row.tablename} uses ` +
        `USING (true), so it applies to every row for ${row.roles}. RLS is on, but this ` +
        `policy grants blanket access. If that isn't intended, scope it — e.g. ` +
        `USING (auth.uid() = user_id).`,
      resource: `public.${row.tablename}.${row.policyname}`
      // No remediation — rewriting an access policy automatically is unsafe.
    }));
  }
};
