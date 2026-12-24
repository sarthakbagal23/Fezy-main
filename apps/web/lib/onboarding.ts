/**
 * First-run onboarding state, stored on the user's default workspace
 * (see migrations 20260705120000_add_onboarding.sql and
 * 20260810120000_add_sites_and_onboarding_state.sql).
 *
 * Reads fail OPEN: if a column doesn't exist yet (migration not applied) or a
 * query errors, we treat onboarding as complete so the app is never blocked.
 */

import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Progress through the build-first flow, persisted so a user who drops mid-way
 * — or who gets redirected out by an OAuth handshake — resumes where they were
 * instead of starting over. The client owns the shape; the server just stores
 * it.
 */
export type OnboardingState = {
  /** Which step to resume on. */
  step?: string;
  /** What they typed on the first screen. */
  idea?: string;
  /** Set once the build succeeded, so a resume lands on the payoff. */
  siteUrl?: string;
  repo?: string;
  repoUrl?: string;
  title?: string;
  /** Elapsed build time in ms, for the "built in 47 seconds" line. */
  elapsedMs?: number;
};

/** Cookie escape hatch — see markOnboardingComplete. Value is the user id so a
 * leftover cookie from another account on this browser cannot skip intro. */
export const ONBOARDED_COOKIE = "muse_onboarded";

export function isOnboardedCookieForUser(
  cookieValue: string | undefined,
  userId: string
): boolean {
  return Boolean(cookieValue) && cookieValue === userId;
}

export async function isOnboardingComplete(
  supabase: SupabaseClient,
  userId: string
): Promise<boolean> {
  try {
    // Selects the whole row on purpose. Naming the column made this query fail
    // outright when `onboarding_completed_at` didn't exist yet, and the catch
    // below reported that as "already onboarded" — which silently disabled
    // onboarding for every new account. With `*`, a missing column simply reads
    // as undefined, i.e. not onboarded, which is the truthful answer.
    const { data, error } = await supabase
      .from("workspaces")
      .select("*")
      .eq("owner_id", userId)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle<Record<string, unknown>>();

    if (error) {
      // Genuinely unknown: don't block the dashboard, but make it findable.
      console.error("Onboarding check failed, assuming complete:", error.message);
      return true;
    }

    if (!data) {
      return false; // brand-new user, no workspace yet → needs onboarding
    }

    return Boolean(data.onboarding_completed_at);
  } catch (error) {
    console.error("Onboarding check threw, assuming complete:", error);
    return true;
  }
}

/**
 * Marks onboarding done. Returns false when the write didn't land, so the
 * caller can set the cookie fallback — otherwise a workspace table that can't
 * record completion would replay onboarding on every single page load, which
 * is a worse failure than never showing it.
 */
export async function markOnboardingComplete(
  supabase: SupabaseClient,
  workspaceId: string
): Promise<boolean> {
  const { error } = await supabase
    .from("workspaces")
    .update({ onboarding_completed_at: new Date().toISOString() })
    .eq("id", workspaceId);

  if (error) {
    console.error("Failed to mark onboarding complete:", error.message);
    return false;
  }

  return true;
}

/**
 * Where a provider OAuth handshake should land the user.
 *
 * Connecting happens inside onboarding now, and the providers redirect back to
 * a fixed path. Sending a mid-flow user to Settings drops them out of
 * onboarding entirely (the dashboard layout then bounces them back to the start
 * of it), so while onboarding is unfinished the flow itself is the return
 * target — it resumes on the connect step with the same query params.
 */
export async function connectionReturnPath(
  supabase: SupabaseClient,
  userId: string
): Promise<string> {
  return (await isOnboardingComplete(supabase, userId))
    ? "/dashboard/settings"
    : "/onboarding";
}

/** Clears completion so the flow can be replayed from Settings. */
export async function resetOnboarding(
  supabase: SupabaseClient,
  workspaceId: string
): Promise<void> {
  await supabase
    .from("workspaces")
    .update({ onboarding_completed_at: null, onboarding_state: {} })
    .eq("id", workspaceId);
}

export async function getOnboardingState(
  supabase: SupabaseClient,
  workspaceId: string
): Promise<OnboardingState> {
  try {
    const { data, error } = await supabase
      .from("workspaces")
      .select("onboarding_state")
      .eq("id", workspaceId)
      .maybeSingle<{ onboarding_state: OnboardingState | null }>();

    if (error || !data?.onboarding_state) return {};

    return data.onboarding_state;
  } catch {
    return {};
  }
}

/** Merges a patch into the stored progress. Best-effort by design. */
export async function saveOnboardingState(
  supabase: SupabaseClient,
  workspaceId: string,
  patch: OnboardingState
): Promise<OnboardingState> {
  const current = await getOnboardingState(supabase, workspaceId);
  const next = { ...current, ...patch };

  try {
    const { error } = await supabase
      .from("workspaces")
      .update({ onboarding_state: next })
      .eq("id", workspaceId);

    if (error) console.error("Failed to save onboarding state:", error.message);
  } catch (error) {
    console.error("Failed to save onboarding state:", error);
  }

  return next;
}

/**
 * Step-level funnel event. Fire-and-forget: telemetry must never be able to
 * break the flow it is measuring.
 */
export async function logOnboardingEvent(
  supabase: SupabaseClient,
  workspaceId: string,
  userId: string | null,
  step: string,
  event: string,
  meta: Record<string, unknown> = {}
): Promise<void> {
  try {
    const { error } = await supabase.from("onboarding_events").insert({
      workspace_id: workspaceId,
      user_id: userId,
      step,
      event,
      meta
    });

    if (error) console.error("Failed to log onboarding event:", error.message);
  } catch (error) {
    console.error("Failed to log onboarding event:", error);
  }
}
