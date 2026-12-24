"use client";

import type { Workspace } from "@muse/shared";
import { WORKSPACE_COOKIE_NAME, WORKSPACE_HEADER_NAME } from "@muse/shared";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";

type WorkspaceContextValue = {
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  activeWorkspaceId: string | null;
  loading: boolean;
  error: string | null;
  setActiveWorkspaceId: (workspaceId: string) => void;
  refreshWorkspaces: () => Promise<void>;
  workspaceHeaders: () => HeadersInit;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function readStoredWorkspaceId(): string | null {
  if (typeof document === "undefined") {
    return null;
  }

  const match = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(`${WORKSPACE_COOKIE_NAME}=`));

  return match ? decodeURIComponent(match.split("=")[1]) : null;
}

function persistWorkspaceId(workspaceId: string): void {
  document.cookie = `${WORKSPACE_COOKIE_NAME}=${encodeURIComponent(workspaceId)}; path=/; max-age=31536000; samesite=lax`;
}

function clearStoredWorkspaceId(): void {
  document.cookie = `${WORKSPACE_COOKIE_NAME}=; path=/; max-age=0; samesite=lax`;
}

export function WorkspaceProvider({ children }: { children: ReactNode }): JSX.Element {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshWorkspaces = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const storedWorkspaceId = readStoredWorkspaceId();
      let response = await fetch("/api/workspaces", {
        cache: "no-store",
        headers: storedWorkspaceId ? { [WORKSPACE_HEADER_NAME]: storedWorkspaceId } : undefined
      });

      // A leftover workspace id from another account used to 404 this whole
      // load, leaving every connector panel with no id (Connect forever).
      if (response.status === 404 && storedWorkspaceId) {
        clearStoredWorkspaceId();
        response = await fetch("/api/workspaces", { cache: "no-store" });
      }
      const payload = (await response.json()) as {
        workspaces?: Workspace[];
        activeWorkspaceId?: string;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Failed to load workspaces.");
      }

      const nextWorkspaces = payload.workspaces ?? [];
      setWorkspaces(nextWorkspaces);

      const resolvedId =
        (storedWorkspaceId && nextWorkspaces.some((workspace) => workspace.id === storedWorkspaceId)
          ? storedWorkspaceId
          : payload.activeWorkspaceId) ??
        nextWorkspaces[0]?.id ??
        null;

      setActiveWorkspaceIdState(resolvedId);

      if (resolvedId) {
        persistWorkspaceId(resolvedId);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load workspaces.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshWorkspaces();
  }, [refreshWorkspaces]);

  const setActiveWorkspaceId = useCallback((workspaceId: string) => {
    setActiveWorkspaceIdState(workspaceId);
    persistWorkspaceId(workspaceId);
  }, []);

  const workspaceHeaders = useCallback((): HeadersInit => {
    if (!activeWorkspaceId) {
      return {};
    }

    return { [WORKSPACE_HEADER_NAME]: activeWorkspaceId };
  }, [activeWorkspaceId]);

  const activeWorkspace = useMemo(
    () => workspaces.find((workspace) => workspace.id === activeWorkspaceId) ?? null,
    [activeWorkspaceId, workspaces]
  );

  const value = useMemo(
    () => ({
      workspaces,
      activeWorkspace,
      activeWorkspaceId,
      loading,
      error,
      setActiveWorkspaceId,
      refreshWorkspaces,
      workspaceHeaders
    }),
    [
      activeWorkspace,
      activeWorkspaceId,
      error,
      loading,
      refreshWorkspaces,
      setActiveWorkspaceId,
      workspaceHeaders,
      workspaces
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);

  if (!context) {
    throw new Error("useWorkspace must be used within WorkspaceProvider.");
  }

  return context;
}
