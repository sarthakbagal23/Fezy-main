"use client";

import { WORKSPACE_HEADER_NAME } from "@muse/shared";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * The screens of the first-run flow, in order.
 *
 * The flow gives people a quick welcome, optional tool connections, then takes
 * them directly to the agent where they learn through real use.
 */
export const STEP_IDS = ["intro", "connect", "chat"] as const;
export type StepId = (typeof STEP_IDS)[number];

export type OnboardingState = {
  step?: StepId;
};

function isStepId(value: unknown): value is StepId {
  return typeof value === "string" && (STEP_IDS as readonly string[]).includes(value);
}

/**
 * Persisted progress + step-level analytics for the first-run flow.
 *
 * Both are best-effort by design: a telemetry or persistence failure must never
 * block someone from getting through onboarding.
 */
export function useOnboarding(workspaceId: string | null) {
  const [state, setState] = useState<OnboardingState>({});
  const [restored, setRestored] = useState(false);
  /** Events fired once per mount, so a re-render can't double-count the funnel. */
  const fired = useRef<Set<string>>(new Set());
  /** Guards the one-time restore fetch. */
  const loaded = useRef(false);

  const headers = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { "content-type": "application/json" };
    if (workspaceId) h[WORKSPACE_HEADER_NAME] = workspaceId;
    return h;
  }, [workspaceId]);

  const track = useCallback(
    (step: string, event: string, meta: Record<string, unknown> = {}): void => {
      void fetch("/api/onboarding/events", {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ step, event, meta })
      }).catch(() => {
        /* telemetry is never load-bearing */
      });
    },
    [headers]
  );

  /** Fires an event at most once per mount — for view/started events. */
  const trackOnce = useCallback(
    (key: string, step: string, event: string, meta: Record<string, unknown> = {}): void => {
      if (fired.current.has(key)) return;
      fired.current.add(key);
      track(step, event, meta);
    },
    [track]
  );

  const save = useCallback(
    (patch: OnboardingState): void => {
      setState((current) => ({ ...current, ...patch }));

      void fetch("/api/onboarding", {
        method: "PATCH",
        headers: headers(),
        body: JSON.stringify({ state: patch })
      }).catch(() => {
        /* progress is a convenience, not a requirement */
      });
    },
    [headers]
  );

  // Restore progress so a drop-out (or an OAuth round-trip) resumes in place.
  // Wait for a real workspace before marking this restored. On a fresh
  // account the provider resolves it asynchronously; fetching without it
  // would permanently mark onboarding as restored against the wrong/default
  // context before that happens.
  useEffect(() => {
    if (!workspaceId || loaded.current) return undefined;
    loaded.current = true;

    let cancelled = false;

    void (async () => {
      try {
        const res = await fetch("/api/onboarding", { cache: "no-store", headers: headers() });
        const data = (await res.json()) as { state?: OnboardingState };

        if (!cancelled && data.state) {
          setState(data.state);
        }
      } catch {
        /* start fresh */
      } finally {
        if (!cancelled) setRestored(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [headers, workspaceId]);

  const complete = useCallback(async (): Promise<void> => {
    try {
      await fetch("/api/onboarding", { method: "POST", headers: headers() });
    } catch {
      /* the layout fails open, so a miss here isn't a trap */
    }
  }, [headers]);

  /** Where to resume: a saved step, honoured only if it's a real step id. */
  const resumeStep: StepId | null = isStepId(state.step) ? state.step : null;

  return { state, save, track, trackOnce, complete, restored, resumeStep };
}
