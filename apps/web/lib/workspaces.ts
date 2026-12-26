import type { Connection, ConnectionProvider, Workspace, WorkspaceConnections } from "@muse/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptIfEncrypted, ensureEncrypted } from "./crypto";

/**
 * Secret fields per provider that must be encrypted at rest in
 * `connections.config`. Everything else (project refs, ids, usernames, expiry
 * timestamps, selected repos) stays plaintext so it remains queryable and
 * inspectable without a key.
 */
const SECRET_FIELDS: Record<ConnectionProvider, readonly string[]> = {
  github: ["accessToken"],
  supabase: ["serviceRoleKey", "accessToken", "refreshToken"],
  vercel: ["token"],
  "google-calendar": ["accessToken", "refreshToken"],
  linkedin: ["accessToken", "refreshToken"]
};

/**
 * Returns a copy of `config` with the provider's secret fields encrypted.
 * Idempotent: values already in the `v1:` form are left untouched, so this is
 * safe to run over a mix of plaintext and ciphertext (e.g. a partial update
 * that spreads an existing, already-encrypted config).
 */
export function encryptConnectionConfig(
  provider: ConnectionProvider,
  config: Record<string, unknown>
): Record<string, unknown> {
  const next = { ...config };

  for (const field of SECRET_FIELDS[provider]) {
    const value = next[field];
    if (typeof value === "string" && value) {
      next[field] = ensureEncrypted(value);
    }
  }

  return next;
}

/**
 * Returns a copy of `config` with the provider's secret fields decrypted.
 * Tolerates legacy plaintext values (returned unchanged) so reads work before
 * the backfill migration has run. Server-side only — never hand the result to
 * the browser without masking.
 */
export function decryptConnectionConfig(
  provider: ConnectionProvider,
  config: Record<string, unknown>
): Record<string, unknown> {
  const next = { ...config };

  for (const field of SECRET_FIELDS[provider]) {
    const value = next[field];
    if (typeof value === "string" && value) {
      next[field] = decryptIfEncrypted(value);
    }
  }

  return next;
}

export type WorkspaceRow = {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  created_at: string;
  updated_at: string;
};

export type ConnectionRow = {
  id: string;
  workspace_id: string;
  provider: ConnectionProvider;
  config: Record<string, unknown>;
  status: Connection["status"];
  created_at: string;
  updated_at: string;
};

/** UUID-only IDs protect PostgREST from stale values such as the legacy
 * literal "default" that may remain in a browser cookie. */
export function isWorkspaceId(value: string | null | undefined): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function mapWorkspaceRow(row: WorkspaceRow): Workspace {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    slug: row.slug,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapConnectionRow(row: ConnectionRow): Connection {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    provider: row.provider,
    config: row.config ?? {},
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function slugifyWorkspaceName(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return slug || "workspace";
}

/** First workspace for a new account — named from the user's email. */
export function defaultWorkplaceName(email: string | null | undefined): string {
  const value = email?.trim();
  return value ? `${value}'s workplace` : "My workplace";
}

export async function listWorkspacesForUser(
  supabase: SupabaseClient,
  userId: string
): Promise<Workspace[]> {
  const { data, error } = await supabase
    .from("workspaces")
    .select("*")
    .eq("owner_id", userId)
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return (data as WorkspaceRow[]).map(mapWorkspaceRow);
}

export async function getWorkspaceForUser(
  supabase: SupabaseClient,
  workspaceId: string,
  userId: string
): Promise<Workspace | null> {
  if (!isWorkspaceId(workspaceId)) {
    return null;
  }

  const { data, error } = await supabase
    .from("workspaces")
    .select("*")
    .eq("id", workspaceId)
    .eq("owner_id", userId)
    .maybeSingle<WorkspaceRow>();

  if (error) {
    throw new Error(error.message);
  }

  return data ? mapWorkspaceRow(data) : null;
}

/** Use a valid requested workspace when available; otherwise resolve the
 * automatically managed default workspace for this user. */
export async function getWorkspaceOrDefaultForUser(
  supabase: SupabaseClient,
  workspaceId: string | null | undefined,
  userId: string
): Promise<Workspace> {
  if (isWorkspaceId(workspaceId)) {
    const workspace = await getWorkspaceForUser(supabase, workspaceId, userId);
    if (workspace) return workspace;
  }

  return getOrCreateDefaultWorkspace(supabase, userId);
}

export async function getOrCreateDefaultWorkspace(
  supabase: SupabaseClient,
  userId: string,
  email?: string | null
): Promise<Workspace> {
  const existing = await listWorkspacesForUser(supabase, userId);

  if (existing.length > 0) {
    return existing[0];
  }

  let ownerEmail = email?.trim() || null;

  if (!ownerEmail) {
    try {
      const { data: authUser } = await supabase.auth.admin.getUserById(userId);
      ownerEmail = authUser.user?.email ?? null;
    } catch {
      /* name falls back below */
    }
  }

  const name = defaultWorkplaceName(ownerEmail);

  const { data, error } = await supabase
    .from("workspaces")
    .insert({
      owner_id: userId,
      name,
      slug: slugifyWorkspaceName(name)
    })
    .select("*")
    .single<WorkspaceRow>();

  if (error || !data) {
    // Dashboard panels can all ask for the implicit workspace at once on a
    // first visit. Another request may have created it milliseconds earlier.
    if (error?.code === "23505") {
      const raced = await listWorkspacesForUser(supabase, userId);
      if (raced.length > 0) return raced[0];
    }
    throw new Error(error?.message ?? "Failed to create default workspace.");
  }

  return mapWorkspaceRow(data);
}

export async function createWorkspace(
  supabase: SupabaseClient,
  userId: string,
  name: string
): Promise<Workspace> {
  const baseSlug = slugifyWorkspaceName(name);
  let slug = baseSlug;
  let attempt = 1;

  while (attempt < 20) {
    const { data, error } = await supabase
      .from("workspaces")
      .insert({
        owner_id: userId,
        name,
        slug
      })
      .select("*")
      .single<WorkspaceRow>();

    if (!error && data) {
      return mapWorkspaceRow(data);
    }

    if (error?.code !== "23505") {
      throw new Error(error?.message ?? "Failed to create workspace.");
    }

    attempt += 1;
    slug = `${baseSlug}-${attempt}`;
  }

  throw new Error("Failed to create workspace slug.");
}

export function resolveWorkspaceId(request: Request, bodyWorkspaceId?: string | null): string | null {
  if (bodyWorkspaceId) {
    return bodyWorkspaceId;
  }

  const headerValue = request.headers.get("x-workspace-id");

  if (headerValue) {
    return headerValue;
  }

  const url = new URL(request.url);
  const queryValue = url.searchParams.get("workspaceId");

  return queryValue;
}

export async function requireWorkspaceForUser(
  supabase: SupabaseClient,
  userId: string,
  request: Request,
  bodyWorkspaceId?: string | null
): Promise<Workspace> {
  const requestedWorkspaceId = resolveWorkspaceId(request, bodyWorkspaceId);

  if (isWorkspaceId(requestedWorkspaceId)) {
    const workspace = await getWorkspaceForUser(supabase, requestedWorkspaceId, userId);

    if (workspace) {
      return workspace;
    }

    // Stale cookies (previous account, deleted workspace, leftover "default"
    // UUID from another user) used to 404 here and take every connector OAuth
    // start with them. Fall through to this user's default instead.
  }

  return getOrCreateDefaultWorkspace(supabase, userId);
}

export async function listConnectionsForWorkspace(
  supabase: SupabaseClient,
  workspaceId: string
): Promise<Connection[]> {
  const { data, error } = await supabase
    .from("connections")
    .select("*")
    .eq("workspace_id", workspaceId)
    .order("provider", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return (data as ConnectionRow[]).map(mapConnectionRow);
}

export function mapConnectionsForAgent(connections: Connection[]): WorkspaceConnections {
  const mapped: WorkspaceConnections = {};

  for (const connection of connections) {
    // Decrypt secrets in memory, as late as possible — right before they are
    // used. They are never persisted in this form.
    //
    // Per-connection isolation matters: one unreadable credential (wrong key,
    // corrupted ciphertext) must not blank out the other providers, which is
    // what a single throw around this loop would do.
    let config: Record<string, unknown>;

    try {
      config = decryptConnectionConfig(connection.provider, connection.config);
    } catch (error) {
      console.error(
        `Failed to decrypt ${connection.provider} connection for workspace ${connection.workspaceId}:`,
        error instanceof Error ? error.message : error
      );
      continue;
    }

    if (connection.provider === "github") {
      const accessToken = config.accessToken;

      if (typeof accessToken === "string" && accessToken) {
        const selected = config.selectedRepos;
        const selectedRepos = Array.isArray(selected)
          ? selected.filter((r): r is string => typeof r === "string" && r.includes("/"))
          : [];

        mapped.github = {
          accessToken,
          ...(selectedRepos.length > 0 ? { selectedRepos } : {})
        };
      }
    }

    if (connection.provider === "supabase") {
      const url = config.url;
      const serviceRoleKey = config.serviceRoleKey;
      const accessToken = config.accessToken;

      if (typeof url === "string" && typeof serviceRoleKey === "string") {
        mapped.supabase = {
          url,
          serviceRoleKey,
          accessToken: typeof accessToken === "string" ? accessToken : undefined
        };
      }
    }

    if (connection.provider === "vercel") {
      const token = config.token;
      const projectId = config.projectId;
      const teamId = config.teamId;

      if (typeof token === "string" && typeof projectId === "string") {
        mapped.vercel = {
          token,
          projectId,
          // Team-owned projects require teamId on every Vercel API call.
          ...(typeof teamId === "string" && teamId ? { teamId } : {})
        };
      }
    }

    if (connection.provider === "google-calendar") {
      const accessToken = config.accessToken;
      const calendarId = config.calendarId;
      const timeZone = config.timeZone;
      const email = config.email;

      if (typeof accessToken === "string" && accessToken) {
        mapped.googleCalendar = {
          accessToken,
          calendarId: typeof calendarId === "string" && calendarId ? calendarId : "primary",
          ...(typeof timeZone === "string" && timeZone ? { timeZone } : {}),
          ...(typeof email === "string" && email ? { email } : {})
        };
      }
    }
  }

  return mapped;
}

export async function upsertConnection(
  supabase: SupabaseClient,
  workspaceId: string,
  provider: ConnectionProvider,
  config: Record<string, unknown>
): Promise<Connection> {
  // Encrypt secret fields before they touch the database. Idempotent, so a
  // partial update that spreads an already-encrypted config won't double-wrap.
  const encryptedConfig = encryptConnectionConfig(provider, config);

  const { data, error } = await supabase
    .from("connections")
    .upsert(
      {
        workspace_id: workspaceId,
        provider,
        config: encryptedConfig,
        status: "connected",
        updated_at: new Date().toISOString()
      },
      { onConflict: "workspace_id,provider" }
    )
    .select("*")
    .single<ConnectionRow>();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to save connection.");
  }

  return mapConnectionRow(data);
}

export async function deleteConnection(
  supabase: SupabaseClient,
  workspaceId: string,
  provider: ConnectionProvider
): Promise<void> {
  const { error } = await supabase
    .from("connections")
    .delete()
    .eq("workspace_id", workspaceId)
    .eq("provider", provider);

  if (error) {
    throw new Error(error.message);
  }
}

export function sanitizeConnectionForClient(connection: Connection): Connection {
  const sanitizedConfig = { ...connection.config };

  // Every secret field is replaced with a short masked fingerprint of the
  // *decrypted* value (e.g. "ghp_...wxyz"). The full secret is never returned
  // to the browser. Secrets are stored as ciphertext, so we decrypt-then-mask;
  // if decryption fails for any reason we fall back to a fixed mask rather than
  // ever exposing raw bytes.
  for (const field of ["accessToken", "serviceRoleKey", "token", "refreshToken"]) {
    const value = sanitizedConfig[field];
    if (typeof value === "string") {
      sanitizedConfig[field] = maskStoredSecret(value);
    }
  }

  return {
    ...connection,
    config: sanitizedConfig
  };
}

function maskStoredSecret(stored: string): string {
  let plain: string;
  try {
    plain = decryptIfEncrypted(stored);
  } catch {
    return "********";
  }
  return maskSecret(plain);
}

function maskSecret(value: string): string {
  if (value.length <= 8) {
    return "********";
  }

  return `${value.slice(0, 4)}...${value.slice(-4)}`;
}
