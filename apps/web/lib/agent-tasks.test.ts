import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { claimPendingTasks } from "./agent-tasks";

/**
 * Models the atomic conditional claim: the first poll's UPDATE matches the
 * pending row and returns it; a second overlapping poll matches nothing
 * (the row is already `dispatched`) and returns an empty set. This mirrors what
 * Postgres guarantees — the test asserts our handling treats the RETURNING set
 * as the authoritative claim.
 */
function mockClaimingSupabase(rowsPerCall: Record<string, unknown>[][]): SupabaseClient {
  let call = 0;
  const builder = {
    update: () => builder,
    eq: () => builder,
    select: () => {
      const rows = rowsPerCall[call] ?? [];
      call += 1;
      return Promise.resolve({ data: rows, error: null });
    }
  };
  return { from: () => builder } as unknown as SupabaseClient;
}

function mockErroringSupabase(): SupabaseClient {
  const builder = {
    update: () => builder,
    eq: () => builder,
    select: () => Promise.resolve({ data: null, error: { message: "boom" } })
  };
  return { from: () => builder } as unknown as SupabaseClient;
}

describe("claimPendingTasks", () => {
  it("hands a pending task to exactly one of two overlapping polls", async () => {
    const task = { id: "t1", status: "pending" };
    const supabase = mockClaimingSupabase([[task], []]);

    const first = await claimPendingTasks(supabase, "w1", "agent-a", "2026-07-15T00:00:00Z");
    const second = await claimPendingTasks(supabase, "w1", "agent-b", "2026-07-15T00:00:01Z");

    expect(first).toEqual([task]);
    expect(second).toEqual([]);
  });

  it("throws when the claim query errors", async () => {
    await expect(
      claimPendingTasks(mockErroringSupabase(), "w1", "agent-a", "2026-07-15T00:00:00Z")
    ).rejects.toThrow("boom");
  });
});
