"use client";

import { ArrowUpRight, FolderGit2 } from "lucide-react";
import { useEffect, useState } from "react";
import { getErrorMessage } from "../../lib/api-error";
import { Button } from "../ui/Button";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";
import { ProjectPickerModal, type PickerItem } from "./ProjectPickerModal";

type SupabaseState =
  | { status: "loading" }
  | { status: "disconnected" }
  // OAuth completed but no project chosen yet.
  | { status: "needs-project" }
  | { status: "connected"; projectName: string; projectRef: string | null };

type SupabaseConnectionPanelProps = {
  workspaceId: string | null;
  /** Open the project picker immediately (e.g. after the OAuth redirect). */
  openProjectSelection?: boolean;
  /** Changes after an OAuth redirect so status is re-read for the same workspace. */
  refreshKey?: string | null;
};

function workspaceQuery(workspaceId: string | null): string {
  return workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : "";
}

export function SupabaseConnectionPanel({
  workspaceId,
  openProjectSelection = false,
  refreshKey
}: SupabaseConnectionPanelProps): JSX.Element {
  const { toast } = useToast();
  const [state, setState] = useState<SupabaseState>({ status: "loading" });
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => {
    void loadStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId, refreshKey]);

  useEffect(() => {
    if (openProjectSelection) {
      setShowPicker(true);
    }
  }, [openProjectSelection]);

  async function loadStatus(): Promise<void> {
    setState({ status: "loading" });

    if (!workspaceId) {
      setState({ status: "disconnected" });
      return;
    }

    try {
      const response = await fetch(`/api/workspaces/${workspaceId}/connections`, {
        cache: "no-store"
      });

      if (!response.ok) {
        setState({ status: "disconnected" });
        return;
      }

      const payload = (await response.json()) as {
        connections: Array<{
          provider: string;
          config: { projectName?: string; projectRef?: string; url?: string };
        }>;
      };

      const supabase = payload.connections.find((c) => c.provider === "supabase");

      if (!supabase) {
        setState({ status: "disconnected" });
        return;
      }

      if (supabase.config.projectRef || supabase.config.url) {
        setState({
          status: "connected",
          projectName: supabase.config.projectName ?? supabase.config.projectRef ?? "Supabase project",
          projectRef: supabase.config.projectRef ?? null
        });
        return;
      }

      setState({ status: "needs-project" });
    } catch {
      setState({ status: "disconnected" });
    }
  }

  function connectOAuth(): void {
    window.location.href = `/api/auth/supabase${workspaceQuery(workspaceId)}`;
  }

  async function loadProjects(): Promise<{ items: PickerItem[]; selectedId: string | null }> {
    const response = await fetch(`/api/auth/supabase/projects${workspaceQuery(workspaceId)}`, {
      cache: "no-store"
    });

    if (!response.ok) {
      const payload = (await response.json()) as { error?: string };
      throw new Error(payload.error ?? "Failed to load Supabase projects.");
    }

    const payload = (await response.json()) as {
      projects: Array<{ ref: string; name: string; region: string }>;
      selectedRef: string | null;
    };

    return {
      items: payload.projects.map((project) => ({
        id: project.ref,
        name: project.name,
        subtitle: `${project.ref} · ${project.region}`
      })),
      selectedId: payload.selectedRef
    };
  }

  async function saveProject(item: PickerItem): Promise<void> {
    const response = await fetch("/api/auth/supabase/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ workspaceId, projectRef: item.id, projectName: item.name })
    });

    const payload = (await response.json()) as { error?: string };

    if (!response.ok) {
      throw new Error(payload.error ?? "Failed to save project.");
    }

  }

  async function disconnect(): Promise<void> {
    if (!workspaceId) return;

    try {
      const response = await fetch(
        `/api/workspaces/${workspaceId}/connections?provider=supabase`,
        { method: "DELETE" }
      );

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "Failed to disconnect.");
      }

      setState({ status: "disconnected" });
      toast({ variant: "success", message: "Supabase disconnected." });
    } catch (err) {
      toast({ variant: "error", message: getErrorMessage(err, "Failed to disconnect.") });
    }
  }

  if (state.status === "loading") {
    return (
      <div className="integration-item">
        <img alt="Supabase" className="integration-icon" src="/supabase.png" />
        <h3 className="integration-title">Supabase</h3>
        <Skeleton height={28} width={80} />
      </div>
    );
  }

  return (
    <>
      <div className="integration-item">
        <img alt="Supabase" className="integration-icon" src="/supabase.png" />
        <h3 className="integration-title">Supabase</h3>

        {state.status === "connected" ? (
          <>
            <Button
              className="integration-manage-btn"
              onClick={() => setShowPicker(true)}
              size="sm"
              variant="ghost"
            >
              <FolderGit2 size={14} />
              Change project
            </Button>
            <span className="integration-connected-badge">Connected</span>
          </>
        ) : state.status === "needs-project" ? (
          <>
            <Button
              className="integration-manage-btn"
              onClick={() => setShowPicker(true)}
              size="sm"
              variant="ghost"
            >
              <FolderGit2 size={14} />
              Select project
            </Button>
            <span className="integration-connected-badge">Connected</span>
          </>
        ) : (
          <Button className="integration-connect-btn" onClick={connectOAuth} size="sm" variant="secondary">
            Connect <ArrowUpRight size={14} />
          </Button>
        )}
      </div>

      {showPicker ? (
        <ProjectPickerModal
          description="Pick the Supabase project this workspace should manage. You can change it anytime."
          load={loadProjects}
          save={saveProject}
          title="Select a Supabase project"
          onClose={() => setShowPicker(false)}
          onSaved={() => void loadStatus()}
        />
      ) : null}
    </>
  );
}
