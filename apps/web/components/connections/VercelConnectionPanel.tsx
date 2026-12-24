"use client";

import { ArrowUpRight, FolderGit2 } from "lucide-react";
import { useEffect, useState } from "react";
import { getErrorMessage } from "../../lib/api-error";
import { Button } from "../ui/Button";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";
import { ProjectPickerModal, type PickerItem } from "./ProjectPickerModal";

type VercelState =
  | { status: "loading" }
  | { status: "disconnected" }
  | { status: "needs-project" }
  | { status: "connected"; projectName: string };

type VercelConnectionPanelProps = {
  workspaceId: string | null;
  /** Open the project picker immediately (e.g. after the OAuth redirect). */
  openProjectSelection?: boolean;
  /** Changes after an OAuth redirect so status is re-read for the same workspace. */
  refreshKey?: string | null;
};

function workspaceQuery(workspaceId: string | null): string {
  return workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : "";
}

export function VercelConnectionPanel({
  workspaceId,
  openProjectSelection = false,
  refreshKey
}: VercelConnectionPanelProps): JSX.Element {
  const { toast } = useToast();
  const [state, setState] = useState<VercelState>({ status: "loading" });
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
          config: { projectId?: string; projectName?: string };
        }>;
      };

      const vercel = payload.connections.find((c) => c.provider === "vercel");

      if (!vercel) {
        setState({ status: "disconnected" });
        return;
      }

      if (vercel.config.projectId) {
        setState({
          status: "connected",
          projectName: vercel.config.projectName ?? vercel.config.projectId
        });
        return;
      }

      setState({ status: "needs-project" });
    } catch {
      setState({ status: "disconnected" });
    }
  }

  function connectOAuth(): void {
    window.location.href = `/api/auth/vercel${workspaceQuery(workspaceId)}`;
  }

  async function loadProjects(): Promise<{ items: PickerItem[]; selectedId: string | null }> {
    const response = await fetch(`/api/auth/vercel/projects${workspaceQuery(workspaceId)}`, {
      cache: "no-store"
    });

    if (!response.ok) {
      const payload = (await response.json()) as { error?: string };
      throw new Error(payload.error ?? "Failed to load Vercel projects.");
    }

    const payload = (await response.json()) as {
      projects: Array<{ id: string; name: string }>;
      selectedProjectId: string | null;
    };

    return {
      items: payload.projects.map((project) => ({ id: project.id, name: project.name })),
      selectedId: payload.selectedProjectId
    };
  }

  async function saveProject(item: PickerItem): Promise<void> {
    const response = await fetch("/api/auth/vercel/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ workspaceId, projectId: item.id, projectName: item.name })
    });

    if (!response.ok) {
      const payload = (await response.json()) as { error?: string };
      throw new Error(payload.error ?? "Failed to save project.");
    }
  }

  async function disconnect(): Promise<void> {
    if (!workspaceId) return;

    try {
      const response = await fetch(
        `/api/workspaces/${workspaceId}/connections?provider=vercel`,
        { method: "DELETE" }
      );

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "Failed to disconnect.");
      }

      setState({ status: "disconnected" });
      toast({ variant: "success", message: "Vercel disconnected." });
    } catch (err) {
      toast({ variant: "error", message: getErrorMessage(err, "Failed to disconnect.") });
    }
  }

  if (state.status === "loading") {
    return (
      <div className="integration-item">
        <img alt="Vercel" className="integration-icon" src="/vercel.png" />
        <h3 className="integration-title">Vercel</h3>
        <Skeleton height={28} width={80} />
      </div>
    );
  }

  return (
    <>
      <div className="integration-item">
        <img alt="Vercel" className="integration-icon" src="/vercel.png" />
        <h3 className="integration-title">Vercel</h3>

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
          description="Pick the Vercel project this workspace should deploy. You can change it anytime."
          load={loadProjects}
          save={saveProject}
          title="Select a Vercel project"
          onClose={() => setShowPicker(false)}
          onSaved={() => void loadStatus()}
        />
      ) : null}
    </>
  );
}
