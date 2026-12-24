"use client";

import { WORKSPACE_HEADER_NAME } from "@muse/shared";
import { useCallback, useEffect, useState } from "react";

export type Watching = {
  tables: number;
  deployments: number;
  sites: number;
  repos: number;
  connected: { github: boolean; supabase: boolean; vercel: boolean; googleCalendar: boolean };
  lastCheckedAt: string | null;
};

/**
 * What Fezy is watching, as real measured counts.
 *
 * Shared by the dashboard home and the chat starters — the starters must only
 * suggest commands the workspace can actually run, and this is the one place
 * that knows.
 */
export function useWatching(workspaceId: string | null): {
  watching: Watching | null;
  reload: () => void;
} {
  const [watching, setWatching] = useState<Watching | null>(null);

  const reload = useCallback(() => {
    const headers: Record<string, string> = {};
    if (workspaceId) headers[WORKSPACE_HEADER_NAME] = workspaceId;

    void (async () => {
      try {
        const res = await fetch("/api/watching", { cache: "no-store", headers });
        if (!res.ok) return;
        setWatching((await res.json()) as Watching);
      } catch {
        /* the all-clear state degrades to no chips */
      }
    })();
  }, [workspaceId]);

  useEffect(() => {
    setWatching(null);
    reload();
  }, [reload]);

  return { watching, reload };
}

/** True when there is genuinely nothing for Fezy to look at. */
export function hasNothingToWatch(watching: Watching | null): boolean {
  if (!watching) return false;

  const { connected } = watching;
  return (
    !connected.github &&
    !connected.supabase &&
    !connected.vercel &&
    watching.sites === 0
  );
}
