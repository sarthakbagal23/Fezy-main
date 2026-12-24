import type { SupabaseClient } from "@supabase/supabase-js";
import type { Connection } from "@muse/shared";
import { describe, expect, it } from "vitest";
import { encryptSecret } from "./crypto";
import {
  decryptConnectionConfig,
  encryptConnectionConfig,
  requireWorkspaceForUser,
  sanitizeConnectionForClient
} from "./workspaces";

const GH_TOKEN = "ghp_secretsecretsecretsecret1234567890";
const SERVICE_KEY = "eyJhbGciOiJIUzI1NiIsServiceRoleKeyPayload.signature";
const VERCEL_TOKEN = "vercel_tok_abcdef1234567890";
const REFRESH = "refresh_abcdef1234567890";

describe("connection config encryption", () => {
  it("round-trips secret fields per provider and leaves non-secrets untouched", () => {
    const enc = encryptConnectionConfig("supabase", {
      url: "https://abc.supabase.co",
      serviceRoleKey: SERVICE_KEY,
      accessToken: "access_123",
      refreshToken: REFRESH,
      projectRef: "abc"
    });

    // Secrets are now ciphertext…
    expect(enc.serviceRoleKey).not.toBe(SERVICE_KEY);
    expect(String(enc.serviceRoleKey).startsWith("v1:")).toBe(true);
    // …non-secrets stay plaintext.
    expect(enc.url).toBe("https://abc.supabase.co");
    expect(enc.projectRef).toBe("abc");

    const dec = decryptConnectionConfig("supabase", enc);
    expect(dec.serviceRoleKey).toBe(SERVICE_KEY);
    expect(dec.accessToken).toBe("access_123");
    expect(dec.refreshToken).toBe(REFRESH);
  });

  it("is idempotent on already-encrypted values", () => {
    const once = encryptConnectionConfig("github", { accessToken: GH_TOKEN });
    const twice = encryptConnectionConfig("github", once);
    expect(twice.accessToken).toBe(once.accessToken);
  });
});

describe("sanitizeConnectionForClient", () => {
  function connection(provider: Connection["provider"], config: Record<string, unknown>): Connection {
    return {
      id: "c1",
      workspaceId: "w1",
      provider,
      config,
      status: "connected",
      createdAt: "2026-07-15T00:00:00Z",
      updatedAt: "2026-07-15T00:00:00Z"
    };
  }

  const cases: Array<[Connection["provider"], Record<string, unknown>, string[], string[]]> = [
    ["github", { accessToken: encryptSecret(GH_TOKEN), githubLogin: "octocat" }, [GH_TOKEN], ["accessToken"]],
    [
      "supabase",
      {
        serviceRoleKey: encryptSecret(SERVICE_KEY),
        accessToken: encryptSecret("access_123"),
        refreshToken: encryptSecret(REFRESH),
        url: "https://abc.supabase.co"
      },
      [SERVICE_KEY, "access_123", REFRESH],
      ["serviceRoleKey", "accessToken", "refreshToken"]
    ],
    ["vercel", { token: encryptSecret(VERCEL_TOKEN), projectId: "prj_1" }, [VERCEL_TOKEN], ["token"]]
  ];

  it.each(cases)("never leaks a %s secret to the client", (provider, config, plaintexts, secretFields) => {
    const sanitized = sanitizeConnectionForClient(connection(provider, config));
    const serialized = JSON.stringify(sanitized.config);

    // No plaintext secret and no stored ciphertext survives serialization.
    for (const plaintext of plaintexts) {
      expect(serialized.includes(plaintext)).toBe(false);
    }
    for (const field of secretFields) {
      expect(serialized.includes(String(config[field]))).toBe(false);
      expect(sanitized.config[field]).toMatch(/\.\.\.|\*{3,}/);
    }
  });

  it("preserves non-secret config fields", () => {
    const sanitized = sanitizeConnectionForClient(
      connection("github", { accessToken: encryptSecret(GH_TOKEN), githubLogin: "octocat" })
    );
    expect(sanitized.config.githubLogin).toBe("octocat");
  });
});

// ── requireWorkspaceForUser ownership enforcement ──────────────────────────

type QueryResult = { data: unknown; error: unknown };

/** Minimal chainable Supabase mock for requested-workspace and default lookups. */
function mockSupabase(requested: QueryResult, defaults: QueryResult): SupabaseClient {
  const thenable = {
    select: () => thenable,
    eq: () => thenable,
    maybeSingle: () => Promise.resolve(requested),
    order: () => Promise.resolve(defaults),
    single: () => Promise.resolve(requested)
  };
  return { from: () => thenable } as unknown as SupabaseClient;
}

describe("requireWorkspaceForUser", () => {
  const requestedWorkspaceId = "1bb5e162-8d48-420b-9d45-2f5ccff2d3b2";

  const defaultWorkspace = {
    id: "2877f91b-ee5d-4d7d-9bab-6793c96fa5cb",
    owner_id: "user-1",
    name: "My workplace",
    slug: "my-workplace",
    created_at: "2026-07-15T00:00:00Z",
    updated_at: "2026-07-15T00:00:00Z"
  };

  it("falls back to the user's default workspace when a requested one is unavailable", async () => {
    const request = new Request("https://muse.dev/api/x", {
      headers: { "x-workspace-id": requestedWorkspaceId }
    });
    // getWorkspaceForUser filters on owner_id, so a non-owner sees null. A
    // stale workspace selection must not block the user's current account.
    const supabase = mockSupabase(
      { data: null, error: null },
      { data: [defaultWorkspace], error: null }
    );

    await expect(requireWorkspaceForUser(supabase, "user-1", request)).resolves.toMatchObject({
      id: defaultWorkspace.id,
      ownerId: "user-1"
    });
  });

  it("returns the workspace when the user owns it", async () => {
    const request = new Request("https://muse.dev/api/x", {
      headers: { "x-workspace-id": requestedWorkspaceId }
    });
    const ownedWorkspace = {
      ...defaultWorkspace,
      id: requestedWorkspaceId,
      name: "Mine",
      slug: "mine"
    };
    const supabase = mockSupabase(
      { data: ownedWorkspace, error: null },
      { data: [defaultWorkspace], error: null }
    );

    const workspace = await requireWorkspaceForUser(supabase, "user-1", request);
    expect(workspace.id).toBe(requestedWorkspaceId);
    expect(workspace.ownerId).toBe("user-1");
  });
});
