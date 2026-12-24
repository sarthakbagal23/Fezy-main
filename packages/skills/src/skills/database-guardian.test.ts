import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isMissingTableError,
  resolveTableName,
  validateTableName
} from "./database-guardian.js";

describe("validateTableName", () => {
  it("accepts plain SQL identifiers", () => {
    for (const name of ["users", "public_users", "_private", "Orders123", "a"]) {
      expect(validateTableName(name)).toBe(name);
    }
  });

  it("rejects injection-shaped inputs", () => {
    const malicious = [
      "users; DROP TABLE users",
      "users--",
      "users'",
      'users"',
      "users`",
      "users/*",
      "us ers",
      "user-name",
      "users;",
      "1users", // must start with a letter or underscore
      "users.orders",
      "public.users",
      "",
      "пользователи", // unicode look-alikes
      "users\n"
    ];

    for (const bad of malicious) {
      expect(validateTableName(bad)).toBeNull();
    }
  });

  it("rejects non-string inputs", () => {
    expect(validateTableName(123)).toBeNull();
    expect(validateTableName(null)).toBeNull();
    expect(validateTableName(undefined)).toBeNull();
    expect(validateTableName({})).toBeNull();
  });
});

describe("isMissingTableError", () => {
  it("recognises a missing table by code or message", () => {
    expect(isMissingTableError({ code: "42P01", message: "" })).toBe(true);
    expect(isMissingTableError({ code: "PGRST205", message: "" })).toBe(true);
    expect(
      isMissingTableError({ message: 'relation "public.waitlists" does not exist' })
    ).toBe(true);
    expect(
      isMissingTableError({ message: "Could not find the table 'public.waitlists'" })
    ).toBe(true);
  });

  it("leaves other failures alone", () => {
    expect(isMissingTableError(null)).toBe(false);
    expect(isMissingTableError(undefined)).toBe(false);
    expect(isMissingTableError({ code: "42703", message: "column does not exi" })).toBe(false);
    expect(isMissingTableError({ message: "permission denied for table waitlist" })).toBe(false);
  });
});

describe("resolveTableName", () => {
  const credentials = {
    url: "https://abc.supabase.co",
    serviceRoleKey: "service-role",
    accessToken: ""
  };

  /** Stubs PostgREST's OpenAPI description with the given table names. */
  function stubTables(tables: string[] | null): void {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        tables === null
          ? ({ ok: false, json: async () => ({}) } as unknown as Response)
          : ({
              ok: true,
              json: async () => ({ definitions: Object.fromEntries(tables.map((t) => [t, {}])) })
            } as unknown as Response)
      )
    );
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("matches the exact name first", async () => {
    stubTables(["waitlist", "waitlists"]);
    await expect(resolveTableName(credentials, "waitlists")).resolves.toEqual({
      table: "waitlists"
    });
  });

  it("resolves the plural a user says to the singular table", async () => {
    stubTables(["waitlist", "users"]);
    await expect(resolveTableName(credentials, "waitlists")).resolves.toEqual({
      table: "waitlist"
    });
  });

  it("resolves a singular request to a plural table", async () => {
    stubTables(["applications"]);
    await expect(resolveTableName(credentials, "application")).resolves.toEqual({
      table: "applications"
    });
  });

  it("resolves -ies plurals", async () => {
    stubTables(["company"]);
    await expect(resolveTableName(credentials, "companies")).resolves.toEqual({
      table: "company"
    });
  });

  it("accepts an unambiguous partial match", async () => {
    stubTables(["waitlist_signups", "users"]);
    await expect(resolveTableName(credentials, "waitlist")).resolves.toEqual({
      table: "waitlist_signups"
    });
  });

  it("names the real tables when nothing matches", async () => {
    stubTables(["users", "orders"]);
    const result = await resolveTableName(credentials, "invoices");

    expect(result).toHaveProperty("error");
    expect((result as { error: string }).error).toContain("users, orders");
  });

  it("falls back to the requested name when introspection is unavailable", async () => {
    stubTables(null);
    await expect(resolveTableName(credentials, "waitlists")).resolves.toEqual({
      table: "waitlists"
    });
  });
});
