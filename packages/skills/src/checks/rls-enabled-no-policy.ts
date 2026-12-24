import type { MonitorFinding } from "@muse/shared";
import { mgmtQuery } from "../skills/database-guardian.js";
import type { Check } from "./types.js";

type NoPolicyRow = { table_name: string };

/**
 * Flags tables that have RLS enabled but zero policies. Such a table is
 * effectively locked to everyone (RLS default-denies), which is almost always
 * an oversight — someone turned RLS on and never wrote a policy.
 *
 * No automatic remediation: writing a policy blind is dangerous, so this only
 * surfaces the problem for a human to resolve.
 */
export const rlsEnabledNoPolicyCheck: Check = {
  id: "rls-enabled-no-policy",
  skill: "database-guardian",
  severity: "warning",

  async run(connections): Promise<MonitorFinding[]> {
    const supabase = connections.supabase;

    if (!supabase?.url || !supabase.serviceRoleKey || !supabase.accessToken) {
      return [];
    }

    const rows = await mgmtQuery<NoPolicyRow>(
      {
        url: supabase.url,
        serviceRoleKey: supabase.serviceRoleKey,
        accessToken: supabase.accessToken
      },
      `
        SELECT c.relname AS table_name
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind = 'r'
          AND c.relrowsecurity = true
          AND NOT EXISTS (
            SELECT 1 FROM pg_policies p
            WHERE p.schemaname = 'public' AND p.tablename = c.relname
          )
        ORDER BY c.relname;
      `
    );

    return rows.map((row) => ({
      checkId: "rls-enabled-no-policy",
      severity: "warning" as const,
      title: `RLS enabled but no policies on \`${row.table_name}\``,
      detail:
        `public.${row.table_name} has row-level security enabled but no policies, so ` +
        `every query against it is denied. If that isn't intentional, add a policy.`,
      resource: `public.${row.table_name}`
      // No remediation — writing a policy blind is unsafe.
    }));
  }
};
