import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  deleteUserProviderCredential,
  getAgentCredentialStatus,
  getUserFishApiKey,
  saveUserApiKey,
  verifyFishApiKey,
  verifyGroqApiKey
} from "./agent-credentials";

afterEach(() => vi.unstubAllGlobals());

type Row = Record<string, unknown>;

type FakeDbOptions = {
  /** Mimics a database that has not run the per-provider migration yet. */
  missingProviderConstraint?: boolean;
};

/** Minimal Supabase query-builder stand-in for the agent_credentials table. */
function fakeCredentialsDb(rows: Row[], options: FakeDbOptions = {}) {
  const upserts: Array<{ row: Row; options: unknown }> = [];

  function matched(filters: Row): Row[] {
    return rows.filter((row) =>
      Object.entries(filters).every(([column, value]) => row[column] === value)
    );
  }

  function chain(kind: "select" | "delete") {
    const filters: Row = {};
    const api = {
      select: () => api,
      eq(column: string, value: unknown) {
        filters[column] = value;
        return api;
      },
      maybeSingle: async () => ({ data: matched(filters)[0] ?? null, error: null }),
      single: async () => ({ data: matched(filters)[0] ?? null, error: null }),
      then(resolve: (value: { data: Row[]; error: null }) => unknown) {
        const hits = matched(filters);
        if (kind === "delete") {
          for (const row of hits) rows.splice(rows.indexOf(row), 1);
        }
        return Promise.resolve({ data: hits.map((row) => ({ ...row })), error: null }).then(resolve);
      }
    };
    return api;
  }

  function failingSingle() {
    const api = {
      select: () => api,
      single: async () => ({
        data: null,
        error: {
          code: "42P10",
          message: "there is no unique or exclusion constraint matching the ON CONFLICT specification"
        }
      })
    };
    return api;
  }

  const client = {
    from() {
      return {
        select: (_columns: string) => chain("select"),
        delete: () => chain("delete"),
        upsert: (row: Row, upsertOptions: unknown) => {
          upserts.push({ row, options: upsertOptions });
          const conflict = (upsertOptions as { onConflict?: string } | null)?.onConflict;
          if (options.missingProviderConstraint && conflict === "user_id,provider") {
            return failingSingle();
          }
          const existing = rows.find(
            (candidate) => candidate.user_id === row.user_id && candidate.provider === row.provider
          );
          const saved = existing ? Object.assign(existing, row) : (rows.push({ ...row }), row);
          const api = {
            select: () => api,
            single: async () => ({ data: { ...saved }, error: null })
          };
          return api;
        }
      };
    }
  };

  return { client: client as unknown as SupabaseClient, rows, upserts };
}

function fishKeyReply(scopes: unknown = ["tts:write", "models:read"]): Response {
  return new Response(JSON.stringify({ key_type: "classic", effective_scopes: scopes }), {
    status: 200
  });
}

describe("verifyGroqApiKey", () => {
  it("rejects a malformed key before making a provider request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(verifyGroqApiKey("too-short")).rejects.toThrow("Enter a valid Groq API key.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts a verified key without retaining provider response data", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{\"data\":[]}", { status: 200 })));

    await expect(verifyGroqApiKey("gsk_abcdefghijklmnopqrstuvwxyz")).resolves.toBe(
      "gsk_abcdefghijklmnopqrstuvwxyz"
    );
  });

  it("rejects a key Groq does not authorize", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 401 })));

    await expect(verifyGroqApiKey("gsk_abcdefghijklmnopqrstuvwxyz")).rejects.toThrow(
      "Groq rejected that API key. Check it and try again."
    );
  });
});

describe("verifyFishApiKey", () => {
  const validKey = "sk-fish-0123456789abcdef0123456789";

  it("rejects a malformed or ephemeral key before making a provider request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(verifyFishApiKey("too-short")).rejects.toThrow("Enter a valid Fish Audio API key.");
    await expect(verifyFishApiKey("ek-fish-0123456789abcdefghij")).rejects.toThrow(/ephemeral token/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("checks the key against Fish Audio's key endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(fishKeyReply());
    vi.stubGlobal("fetch", fetchMock);

    await expect(verifyFishApiKey(`  ${validKey}  `)).resolves.toBe(validKey);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.fish.audio/apikey/self",
      expect.objectContaining({ headers: { Authorization: `Bearer ${validKey}` } })
    );
  });

  it("rejects a scoped key that cannot write speech", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fishKeyReply(["models:read"])));

    await expect(verifyFishApiKey(validKey)).rejects.toThrow(/tts:write/);
  });

  it("accepts a key when Fish Audio omits scope details", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 200 })));

    await expect(verifyFishApiKey(validKey)).resolves.toBe(validKey);
  });

  it("rejects a key Fish Audio does not authorize", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 401 })));

    await expect(verifyFishApiKey(validKey)).rejects.toThrow(
      "Fish Audio rejected that API key. Check it and try again."
    );
  });

  it("reports when Fish Audio cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));

    await expect(verifyFishApiKey(validKey)).rejects.toThrow(
      "Couldn't reach Fish Audio to verify this key. Try again shortly."
    );
  });
});

describe("multi-provider credential storage", () => {
  const validKey = "sk-fish-0123456789abcdef0123456789";
  const groqKey = "gsk_abcdefghijklmnopqrstuvwxyz";

  it("reports Groq and Fish Audio keys separately", async () => {
    const db = fakeCredentialsDb([
      {
        user_id: "u1",
        provider: "groq",
        key_hint: "gsk_••••••••abcd",
        updated_at: "2026-12-22T10:00:00.000Z",
        encrypted_api_key: "v1:x"
      }
    ]);

    const status = await getAgentCredentialStatus(db.client, "u1");

    expect(status.groq).toEqual({
      configured: true,
      provider: "groq",
      updatedAt: "2026-12-22T10:00:00.000Z",
      maskedKey: "gsk_••••••••abcd"
    });
    expect(status.fish).toEqual({ configured: false, provider: null, updatedAt: null, maskedKey: null });
  });

  it("saves a Fish Audio key beside an existing Groq key", async () => {
    const db = fakeCredentialsDb([
      {
        user_id: "u1",
        provider: "groq",
        key_hint: "gsk_••••••••abcd",
        updated_at: "2026-12-22T10:00:00.000Z",
        encrypted_api_key: "v1:x"
      }
    ]);

    const saved = await saveUserApiKey(db.client, "u1", "fish", validKey);

    expect(saved).toMatchObject({
      configured: true,
      provider: "fish",
      maskedKey: "sk-f••••••••6789"
    });
    expect(db.upserts[0].options).toEqual({ onConflict: "user_id,provider" });
    expect(db.upserts[0].row.encrypted_api_key).not.toBe(validKey);
    expect(db.rows).toHaveLength(2);
    expect(db.rows[0]).toMatchObject({ provider: "groq", encrypted_api_key: "v1:x" });
  });

  it("removes only the requested provider's key", async () => {
    const db = fakeCredentialsDb([
      { user_id: "u1", provider: "groq", key_hint: "gsk_••••••••abcd", updated_at: "t", encrypted_api_key: "v1:x" },
      { user_id: "u1", provider: "fish", key_hint: "sk-f••••••••6789", updated_at: "t", encrypted_api_key: "v1:y" }
    ]);

    await deleteUserProviderCredential(db.client, "u1", "fish");

    expect(db.rows.map((row) => row.provider)).toEqual(["groq"]);
  });

  it("decrypts a saved Fish Audio key for the user's own request", async () => {
    const db = fakeCredentialsDb([]);

    await saveUserApiKey(db.client, "u1", "fish", validKey);

    await expect(getUserFishApiKey(db.client, "u1")).resolves.toBe(validKey);
  });

  it("keeps saving the Groq key before the per-provider migration runs", async () => {
    const db = fakeCredentialsDb(
      [
        {
          user_id: "u1",
          provider: "groq",
          key_hint: "gsk_••••••••abcd",
          updated_at: "2026-12-22T10:00:00.000Z",
          encrypted_api_key: "v1:x"
        }
      ],
      { missingProviderConstraint: true }
    );

    const saved = await saveUserApiKey(db.client, "u1", "groq", groqKey);

    expect(saved).toMatchObject({ configured: true, provider: "groq" });
    expect(db.upserts.map((call) => call.options)).toEqual([
      { onConflict: "user_id,provider" },
      { onConflict: "user_id" }
    ]);
    expect(db.rows).toHaveLength(1);
    expect(db.rows[0].encrypted_api_key).not.toBe("v1:x");
  });

  it("explains that Fish Audio storage is not ready before the migration runs", async () => {
    const db = fakeCredentialsDb([], { missingProviderConstraint: true });

    await expect(saveUserApiKey(db.client, "u1", "fish", validKey)).rejects.toThrow(
      "Fish Audio key storage isn't ready yet. Try again shortly."
    );
  });
});
