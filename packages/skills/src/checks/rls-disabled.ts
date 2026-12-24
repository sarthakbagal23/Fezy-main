import type { MonitorFinding } from "@muse/shared";
import { databaseGuardian } from "../skills/database-guardian.js";
import type { Check } from "./types.js";

type RlsTable = { table: string; rlsEnabled: boolean };

/**
 * Flags any public table with row-level security turned off — the single most
 * common way a Supabase project leaks every row to anyone holding the anon key.
 *
 * Reuses the database-guardian `rls_status` action rather than re-querying, and
 * remediates via its `enable_rls` action.
 */
export const rlsDisabledCheck: Check = {
  id: "rls-disabled",
  skill: "database-guardian",
  severity: "critical",

  async run(connections): Promise<MonitorFinding[]> {
    const supabase = connections.supabase;

    // Management-API-backed status needs a personal access token. Without full
    // Supabase credentials there is nothing to check.
    if (!supabase?.url || !supabase.serviceRoleKey || !supabase.accessToken) {
      return [];
    }

    const result = await databaseGuardian.execute("rls_status", {}, {
      url: supabase.url,
      serviceRoleKey: supabase.serviceRoleKey,
      accessToken: supabase.accessToken
    });

    if (!result.success || !result.data) {
      return [];
    }

    const tables = (result.data as { tables?: RlsTable[] }).tables ?? [];

    return tables
      .filter((table) => !table.rlsEnabled)
      .map((table) => ({
        checkId: "rls-disabled",
        severity: "critical" as const,
        title: `RLS disabled on \`${table.table}\``,
        detail:
          `Row-level security is off on public.${table.table}. Any client using the ` +
          `project's anon key can read or write every row in this table.`,
        resource: `public.${table.table}`,
        remediation: {
          skill: "database-guardian" as const,
          action: "enable_rls",
          params: { table: table.table }
        }
      }));
  }
};
