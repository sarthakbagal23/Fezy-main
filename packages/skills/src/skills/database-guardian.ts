import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import WebSocket from "ws";
import type { TaskResult } from "@muse/shared";
import type { Skill } from "./types.js";

export type SupabaseCredentials = {
  url: string;
  serviceRoleKey: string;
  accessToken: string; // Supabase personal access token — required
};

type MgmtTableRow = {
  table_name: string;
  rls_enabled: boolean;
  row_count: number | string;
};

type MgmtColumnRow = {
  column_name: string;
  data_type: string;
  is_nullable: string;
};

const TABLE_NAME_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

/**
 * Fez never guesses at someone's data. When a request leaves out what to act on,
 * these say exactly how to put it, once, instead of starting a round of questions.
 */
const NEEDS_TABLE = 'Name the table and I\'ll do it, like "show me the orders table".';
const NEEDS_ROW = 'Say which row, like "delete the user where id is 123".';

function fail(error: string): TaskResult {
  return { success: false, error };
}

function extractProjectRef(url: string): string | null {
  try {
    const hostname = new URL(url).hostname;
    const match = hostname.match(/^([a-z0-9-]+)\.supabase\.co$/i);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

/**
 * Actions that go through the Management API and therefore need the Supabase
 * OAuth/personal access token. Everything else runs on the service role key
 * over PostgREST, and must keep working when only that key is available —
 * reading rows shouldn't fail on a management permission.
 */
const MANAGEMENT_ACTIONS = new Set(["rls_status", "enable_rls", "get_schema"]);

function requireCredentials(
  credentials: unknown,
  needsAccessToken: boolean
): SupabaseCredentials | TaskResult {
  const creds = credentials as Partial<SupabaseCredentials>;

  if (!creds.url || !creds.serviceRoleKey) {
    return fail("Supabase credentials are not configured. Connect Supabase in Settings.");
  }

  if (needsAccessToken && !creds.accessToken) {
    return fail(
      "This action needs Supabase's Management API. Reconnect Supabase in " +
      "Settings → Connections, or add a personal access token from " +
      "supabase.com/dashboard/account/tokens."
    );
  }

  return {
    url: creds.url,
    serviceRoleKey: creds.serviceRoleKey,
    accessToken: creds.accessToken ?? ""
  };
}

function getClient(credentials: SupabaseCredentials): SupabaseClient {
  return createClient(credentials.url, credentials.serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    // supabase-js always builds a RealtimeClient, which needs a WebSocket.
    // Electron ships Node 20, which has no native WebSocket, so we supply `ws`
    // explicitly. We never use realtime — this exists purely to construct the
    // client. Do NOT drop the `ws` dependency: it has no static import elsewhere
    // but is required at runtime.
    realtime: { transport: WebSocket as unknown as never }
  });
}

function requireProjectRef(credentials: SupabaseCredentials): string {
  const ref = extractProjectRef(credentials.url);
  if (!ref) throw new Error("Could not extract project ref from Supabase URL.");
  return ref;
}

export function validateTableName(table: unknown): string | null {
  if (typeof table !== "string" || !TABLE_NAME_PATTERN.test(table)) return null;
  return table;
}

/* ── Table name resolution ────────────────────────────────────────────────── */

/**
 * True when PostgREST is telling us the table simply isn't there.
 *
 * Users say "waitlists" for a table called `waitlist`, so a missing table is a
 * routine, recoverable condition — not a dead end.
 */
export function isMissingTableError(
  error: { message?: string; code?: string } | null | undefined
): boolean {
  if (!error) return false;
  // 42P01 = undefined_table (Postgres); PGRST205 = not in PostgREST's schema cache.
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  return /does not exist|could not find the table/i.test(error.message ?? "");
}

/** Singular/plural spellings of a name the user typed. */
function nameVariants(requested: string): string[] {
  const lower = requested.toLowerCase();
  const variants = new Set<string>([lower]);

  if (lower.endsWith("ies")) variants.add(`${lower.slice(0, -3)}y`);
  if (lower.endsWith("es")) variants.add(lower.slice(0, -2));
  if (lower.endsWith("s")) variants.add(lower.slice(0, -1));
  else {
    variants.add(`${lower}s`);
    variants.add(`${lower}es`);
  }

  return [...variants];
}

/**
 * Lists the tables the project exposes over REST.
 *
 * Deliberately uses PostgREST's own OpenAPI description rather than the
 * Management API: it needs only the service role key, so table lookup keeps
 * working when the Supabase OAuth token is missing, expired, or under-scoped.
 */
export async function listRestTables(credentials: SupabaseCredentials): Promise<string[]> {
  try {
    const response = await fetch(`${credentials.url.replace(/\/$/, "")}/rest/v1/`, {
      headers: {
        apikey: credentials.serviceRoleKey,
        Authorization: `Bearer ${credentials.serviceRoleKey}`,
        Accept: "application/openapi+json"
      }
    });

    if (!response.ok) return [];

    const spec = (await response.json()) as {
      definitions?: Record<string, unknown>;
      paths?: Record<string, unknown>;
    };

    const fromDefinitions = spec.definitions ? Object.keys(spec.definitions) : [];
    const fromPaths = spec.paths
      ? Object.keys(spec.paths)
          .filter((path) => path.startsWith("/") && path.length > 1 && !path.startsWith("/rpc/"))
          .map((path) => path.slice(1))
      : [];

    return [...new Set([...fromDefinitions, ...fromPaths])].filter((name) =>
      TABLE_NAME_PATTERN.test(name)
    );
  } catch {
    return [];
  }
}

/**
 * Maps what the user said onto a table that actually exists — exact match
 * first, then singular/plural, then a unique partial match. Returns an error
 * naming the real tables when nothing fits, which is far more useful than
 * PostgREST's raw "relation does not exist".
 */
export async function resolveTableName(
  credentials: SupabaseCredentials,
  requested: string
): Promise<{ table: string } | { error: string }> {
  const tables = await listRestTables(credentials);

  // Introspection unavailable — let the caller's original error stand.
  if (tables.length === 0) return { table: requested };

  const lower = requested.toLowerCase();
  const exact = tables.find((name) => name.toLowerCase() === lower);
  if (exact) return { table: exact };

  for (const variant of nameVariants(requested)) {
    const hit = tables.find((name) => name.toLowerCase() === variant);
    if (hit) return { table: hit };
  }

  // "waitlist" → "waitlist_signups", but only when it's unambiguous.
  const partial = tables.filter(
    (name) => name.toLowerCase().includes(lower) || lower.includes(name.toLowerCase())
  );
  if (partial.length === 1) return { table: partial[0] };

  return {
    error: `There's no table called "${requested}" in this project. Tables here: ${tables.join(", ")}.`
  };
}

/** Run an arbitrary SQL query via the Supabase Management API. */
export async function mgmtQuery<T = Record<string, unknown>>(
  credentials: SupabaseCredentials,
  sql: string
): Promise<T[]> {
  const projectRef = requireProjectRef(credentials);

  const response = await fetch(
    `https://api.supabase.com/v1/projects/${projectRef}/database/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${credentials.accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ query: sql })
    }
  );

  if (!response.ok) {
    const body = await response.text();
    let msg = body || response.statusText;
    try {
      const parsed = JSON.parse(body) as { message?: string; error?: string };
      msg = parsed.message ?? parsed.error ?? msg;
    } catch { /* ignore */ }

    // Supabase answers a token problem with a bare "Unauthorized", which tells
    // the user nothing. Running SQL through the Management API needs the
    // Database *write* scope, and scope changes only take effect after a fresh
    // authorization — so name both.
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        `Supabase rejected this request (${response.status} ${msg}). Running SQL needs the ` +
        "Database write scope on the Supabase OAuth app, and a connection authorized " +
        "before that scope was granted keeps the old permissions. Reconnect Supabase in " +
        "Settings → Connections, then try again."
      );
    }

    throw new Error(msg);
  }

  const payload = (await response.json()) as T[] | { result?: T[] };
  return Array.isArray(payload) ? payload : (payload.result ?? []);
}

/**
 * Confirms a table exists, resolving a near-miss name if it doesn't.
 * The probe is a HEAD request, so it transfers no rows.
 */
async function ensureTable(
  credentials: SupabaseCredentials,
  requested: string
): Promise<{ table: string } | { error: string }> {
  const { error } = await getClient(credentials)
    .from(requested)
    .select("*", { count: "exact", head: true });

  if (!isMissingTableError(error)) {
    return error ? { error: error.message } : { table: requested };
  }

  const resolved = await resolveTableName(credentials, requested);
  if ("error" in resolved) return resolved;
  if (resolved.table === requested) {
    return { error: error?.message ?? `No table called ${requested}.` };
  }

  return { table: resolved.table };
}

/**
 * The table's text-ish columns, for a blind value search.
 *
 * Prefers information_schema via the Management API, but falls back to
 * inspecting a sample row when that token is missing or under-scoped — a
 * read-only search shouldn't fail on a management permission.
 */
async function textColumnsOf(
  credentials: SupabaseCredentials,
  table: string
): Promise<string[]> {
  try {
    const columns = await mgmtQuery<MgmtColumnRow>(
      credentials,
      `SELECT column_name, data_type, is_nullable
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = '${table}'
       ORDER BY ordinal_position;`
    );

    const textColumns = columns
      .filter((c) => /char|text|uuid|citext/i.test(c.data_type))
      .map((c) => c.column_name)
      .filter((name) => TABLE_NAME_PATTERN.test(name));

    if (textColumns.length > 0) return textColumns;
  } catch {
    /* fall through to the sample-row inspection below */
  }

  const { data } = await getClient(credentials).from(table).select("*").limit(1);
  const sample = (data ?? [])[0] as Record<string, unknown> | undefined;

  if (!sample) return [];

  return Object.entries(sample)
    .filter(([name, value]) => typeof value === "string" && TABLE_NAME_PATTERN.test(name))
    .map(([name]) => name);
}

// ─── Actions ──────────────────────────────────────────────────────────────────

async function rlsStatus(credentials: SupabaseCredentials): Promise<TaskResult> {
  const rows = await mgmtQuery<MgmtTableRow>(credentials, `
    SELECT
      c.relname                                         AS table_name,
      c.relrowsecurity                                  AS rls_enabled,
      GREATEST(COALESCE(s.n_live_tup, 0), 0)::bigint   AS row_count
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
    WHERE n.nspname = 'public' AND c.relkind = 'r'
    ORDER BY c.relname;
  `);

  return {
    success: true,
    data: {
      tables: rows.map((r) => ({
        table:      r.table_name,
        name:       r.table_name,
        rowCount:   Number(r.row_count ?? 0),
        rlsEnabled: Boolean(r.rls_enabled),
        rls_enabled: Boolean(r.rls_enabled)
      }))
    }
  };
}

async function enableRls(
  credentials: SupabaseCredentials,
  params: Record<string, unknown>
): Promise<TaskResult> {
  const table = validateTableName(params.table);
  if (!table) return fail(NEEDS_TABLE);

  await mgmtQuery(credentials, `ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);

  return { success: true, message: `RLS enabled on ${table}` };
}

async function getSchema(
  credentials: SupabaseCredentials,
  params: Record<string, unknown>
): Promise<TaskResult> {
  const table = validateTableName(params.table);
  if (!table) return fail(NEEDS_TABLE);

  const rows = await mgmtQuery<MgmtColumnRow>(credentials, `
    SELECT column_name, data_type, is_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = '${table}'
    ORDER BY ordinal_position;
  `);

  return {
    success: true,
    data: {
      columns: rows.map((r) => ({
        name:     r.column_name,
        type:     r.data_type,
        nullable: r.is_nullable === "YES"
      }))
    }
  };
}

/**
 * Answers "how many X do I have?" with a single number.
 *
 * Split out from get_rows because a count is a different question from a
 * listing: it uses a HEAD request (no rows transferred) and returns a shape the
 * UI renders as one large figure.
 */
async function countRows(
  credentials: SupabaseCredentials,
  params: Record<string, unknown>
): Promise<TaskResult> {
  const requested = validateTableName(params.table);
  if (!requested) return fail(NEEDS_TABLE);

  const client = getClient(credentials);
  const countOn = (name: string): PromiseLike<{ count: number | null; error: { message: string; code?: string } | null }> =>
    client.from(name).select("*", { count: "exact", head: true });

  let table = requested;
  let { count, error } = await countOn(table);

  // "how many waitlists" against a table called `waitlist`.
  if (isMissingTableError(error)) {
    const resolved = await resolveTableName(credentials, requested);
    if ("error" in resolved) return fail(resolved.error);
    if (resolved.table === table) return fail(error?.message ?? `No table called ${requested}.`);

    table = resolved.table;
    ({ count, error } = await countOn(table));
  }

  if (error) return fail(error.message);

  const total = count ?? 0;

  return {
    success: true,
    message: `${total} row${total === 1 ? "" : "s"} in ${table}.`,
    // `kind` lets the UI render a headline figure instead of an empty table.
    data: { kind: "count", table, count: total, requestedTable: requested }
  };
}

async function getRows(
  credentials: SupabaseCredentials,
  params: Record<string, unknown>
): Promise<TaskResult> {
  const requested = validateTableName(params.table);
  if (!requested) return fail(NEEDS_TABLE);

  const limit = typeof params.limit === "number" && params.limit > 0 ? params.limit : 100;
  const client = getClient(credentials);
  const read = (name: string) => client.from(name).select("*", { count: "exact" }).limit(limit);

  let table = requested;
  let { data, error, count } = await read(table);

  if (isMissingTableError(error)) {
    const resolved = await resolveTableName(credentials, requested);
    if ("error" in resolved) return fail(resolved.error);
    if (resolved.table !== table) {
      table = resolved.table;
      ({ data, error, count } = await read(table));
    }
  }

  if (error) return fail(error.message);

  const rows = data ?? [];

  // `count` is the table total; `returned` is how many the limit let through.
  // Reporting both stops "14 rows" appearing above a single row.
  return {
    success: true,
    data: { rows, count: count ?? rows.length, returned: rows.length, table }
  };
}

/**
 * Finds rows matching a value — "is this email in the waitlist?".
 *
 * `column` is optional: when omitted the value is searched across every text
 * column in the table, so a user can ask about a value without knowing the
 * schema. Matching is case-insensitive and substring-based by default; pass
 * `exact: true` for an equality match.
 */
async function findRows(
  credentials: SupabaseCredentials,
  params: Record<string, unknown>
): Promise<TaskResult> {
  const requested = validateTableName(params.table);
  if (!requested) return fail(NEEDS_TABLE);

  if (params.value === undefined || params.value === null || params.value === "") {
    return fail('Say what to look for, like "find ada@example.com in users".');
  }

  const value = String(params.value);
  const exact = params.exact === true || params.exact === "true";
  const limit = typeof params.limit === "number" && params.limit > 0 ? params.limit : 50;
  const client = getClient(credentials);

  // Resolve up front: the column lookup below needs the table's real name.
  const found = await ensureTable(credentials, requested);
  if ("error" in found) return fail(found.error);
  const table = found.table;

  let query = client.from(table).select("*", { count: "exact" }).limit(limit);

  if (params.column !== undefined) {
    const column = validateTableName(params.column);
    if (!column) return fail("Invalid param: column");

    query = exact ? query.eq(column, value) : query.ilike(column, `%${value}%`);
  } else {
    // No column named — search every text-ish column.
    const textColumns = await textColumnsOf(credentials, table);

    if (textColumns.length === 0) {
      return fail(
        `No text columns in ${table} to search. Name the column explicitly.`
      );
    }

    // Quote the value so commas/dots in it can't break PostgREST's or() syntax.
    const safeValue = value.replace(/["\\]/g, "");
    const filters = textColumns
      .map((name) => `${name}.ilike."%${safeValue}%"`)
      .join(",");

    query = query.or(filters);
  }

  const { data, error, count } = await query;
  if (error) return fail(error.message);

  const rows = data ?? [];
  const total = count ?? rows.length;

  return {
    success: true,
    message:
      total === 0
        ? `No match for "${value}" in ${table}.`
        : `Found ${total} match${total === 1 ? "" : "es"} for "${value}" in ${table}.`,
    data: { rows, count: total, returned: rows.length, found: total > 0 }
  };
}

async function deleteRow(
  credentials: SupabaseCredentials,
  params: Record<string, unknown>
): Promise<TaskResult> {
  const table = validateTableName(params.table);
  const primaryKey = params.primaryKey;

  if (!table) return fail(NEEDS_TABLE);
  if (typeof primaryKey !== "string" || !TABLE_NAME_PATTERN.test(primaryKey)) {
    return fail(NEEDS_ROW);
  }
  if (params.primaryKeyValue === undefined) {
    return fail(NEEDS_ROW);
  }

  const client = getClient(credentials);
  const { error } = await client.from(table).delete().eq(primaryKey, params.primaryKeyValue);
  if (error) return fail(error.message);

  return { success: true, message: "Row deleted" };
}

/**
 * Deletes every row in a table, optionally narrowed to `column = value`.
 *
 * Separate from delete_row because "delete everything" and "delete this one
 * record" are different intents with very different blast radius — collapsing
 * them into one action invites a mis-parse that wipes a table.
 */
async function deleteAllRows(
  credentials: SupabaseCredentials,
  params: Record<string, unknown>
): Promise<TaskResult> {
  const table = validateTableName(params.table);
  if (!table) return fail(NEEDS_TABLE);

  const client = getClient(credentials);
  let query = client.from(table).delete({ count: "exact" });

  // Optional filter, e.g. "delete all applications where status is rejected".
  const column = params.column;
  if (column !== undefined) {
    if (typeof column !== "string" || !TABLE_NAME_PATTERN.test(column)) {
      return fail("Invalid param: column");
    }
    if (params.value === undefined) {
      return fail("Missing required param: value (needed when filtering by column)");
    }
    query = query.eq(column, params.value);
  } else {
    // PostgREST refuses an unfiltered DELETE, so match every row explicitly.
    query = query.not("ctid", "is", null);
  }

  const { error, count } = await query;
  if (error) return fail(error.message);

  const deleted = count ?? 0;
  return {
    success: true,
    message:
      deleted === 0
        ? `No rows matched in ${table}.`
        : `Deleted ${deleted} row${deleted === 1 ? "" : "s"} from ${table}.`,
    data: { deleted }
  };
}

async function insertRow(
  credentials: SupabaseCredentials,
  params: Record<string, unknown>
): Promise<TaskResult> {
  const table = validateTableName(params.table);
  const row = params.row;

  if (!table) return fail(NEEDS_TABLE);
  if (!row || typeof row !== "object" || Array.isArray(row)) {
    return fail('Say what goes in the row, like "add Ada, ada@example.com to users".');
  }

  const client = getClient(credentials);
  const { data, error } = await client
    .from(table)
    .insert(row as Record<string, unknown>)
    .select()
    .single();

  if (error) return fail(error.message);

  return { success: true, data: { inserted: data } };
}

// ─── Skill export ─────────────────────────────────────────────────────────────

export const databaseGuardian: Skill = {
  name: "database-guardian",
  actions: [
    "rls_status",
    "enable_rls",
    "get_schema",
    "get_rows",
    "count_rows",
    "find_rows",
    "delete_row",
    "delete_all_rows",
    "insert_row"
  ],
  async execute(action, params, credentials): Promise<TaskResult> {
    try {
      const resolved = requireCredentials(credentials, MANAGEMENT_ACTIONS.has(action));
      if ("success" in resolved) return resolved;

      switch (action) {
        case "rls_status":  return await rlsStatus(resolved);
        case "enable_rls":  return await enableRls(resolved, params);
        case "get_schema":  return await getSchema(resolved, params);
        case "get_rows":    return await getRows(resolved, params);
        case "count_rows":  return await countRows(resolved, params);
        case "find_rows":   return await findRows(resolved, params);
        case "delete_row":  return await deleteRow(resolved, params);
        case "delete_all_rows": return await deleteAllRows(resolved, params);
        case "insert_row":  return await insertRow(resolved, params);
        default:            return fail(`Unknown action: ${action}`);
      }
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Action failed");
    }
  }
};
