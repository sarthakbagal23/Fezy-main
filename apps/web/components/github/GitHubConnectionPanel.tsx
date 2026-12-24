"use client";

import { ArrowUpRight, Settings } from "lucide-react";
import { useEffect, useState } from "react";
import { getErrorMessage } from "../../lib/api-error";
import { Button } from "../ui/Button";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";
import { RepoSelectionModal } from "./RepoSelectionModal";

type GitHubState =
  | { status: "loading" }
  | { status: "disconnected" }
  | {
      status: "connected";
      githubLogin: string | null;
      selectedRepos: string[];
    };

type GitHubConnectionPanelProps = {
  workspaceId: string | null;
  /** Show the repo selection modal immediately (e.g. after OAuth redirect) */
  openRepoSelection?: boolean;
  /** Changes after an OAuth redirect so status is re-read for the same workspace. */
  refreshKey?: string | null;
};

export function GitHubConnectionPanel({
  workspaceId,
  openRepoSelection = false,
  refreshKey
}: GitHubConnectionPanelProps): JSX.Element {
  const { toast } = useToast();
  const [state, setState] = useState<GitHubState>({ status: "loading" });
  const [showRepoModal, setShowRepoModal] = useState(openRepoSelection);

  useEffect(() => {
    void loadStatus();
  }, [workspaceId, refreshKey]);

  // Open repo selection immediately if redirected back from OAuth
  useEffect(() => {
    if (openRepoSelection) {
      setShowRepoModal(true);
    }
  }, [openRepoSelection]);

  async function loadStatus(): Promise<void> {
    setState({ status: "loading" });

    if (!workspaceId) {
      setState({ status: "disconnected" });
      return;
    }

    try {
      const response = await fetch(
        `/api/workspaces/${workspaceId}/connections`,
        { cache: "no-store" }
      );

      if (!response.ok) {
        setState({ status: "disconnected" });
        return;
      }

      const payload = (await response.json()) as {
        connections: Array<{
          provider: string;
          config: {
            githubLogin?: string;
            selectedRepos?: string[];
          };
        }>;
      };

      const github = payload.connections.find((c) => c.provider === "github");

      if (!github) {
        setState({ status: "disconnected" });
        return;
      }

      setState({
        status: "connected",
        githubLogin: github.config.githubLogin ?? null,
        selectedRepos: Array.isArray(github.config.selectedRepos)
          ? github.config.selectedRepos
          : []
      });
    } catch {
      setState({ status: "disconnected" });
    }
  }

  async function disconnect(): Promise<void> {
    if (!workspaceId) {
      return;
    }

    try {
      const response = await fetch(
        `/api/workspaces/${workspaceId}/connections?provider=github`,
        { method: "DELETE" }
      );

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "Failed to disconnect GitHub.");
      }

      setState({ status: "disconnected" });
      toast({ variant: "success", message: "GitHub disconnected." });
    } catch (err) {
      toast({
        variant: "error",
        message: getErrorMessage(err, "Failed to disconnect GitHub.")
      });
    }
  }

  function handleReposSaved(selectedRepos: string[]): void {
    if (state.status === "connected") {
      setState({ ...state, selectedRepos });
    }
  }

  if (state.status === "loading") {
    return (
      <div className="integration-item">
        <img alt="GitHub" className="integration-icon" src="/github.png" />
        <h3 className="integration-title">GitHub</h3>
        <Skeleton height={28} width={80} />
      </div>
    );
  }

  function handleConnect(): void {
    const params = new URLSearchParams();
    if (workspaceId) {
      params.set("workspaceId", workspaceId);
    }
    window.location.href = `/api/auth/github?${params.toString()}`;
  }

  return (
    <>
      <div className="integration-item">
        <img alt="GitHub" className="integration-icon" src="/github.png" />
        <h3 className="integration-title">GitHub</h3>

        {state.status === "disconnected" ? (
          <Button className="integration-connect-btn" onClick={handleConnect} size="sm" variant="secondary">
            Connect <ArrowUpRight size={14} />
          </Button>
        ) : (
          <>
            <Button
              className="integration-manage-btn"
              onClick={() => setShowRepoModal(true)}
              size="sm"
              variant="ghost"
            >
              <Settings size={14} />
              Manage repositories
            </Button>
            <span className="integration-connected-badge">Connected</span>
          </>
        )}
      </div>

      {showRepoModal ? (
        <RepoSelectionModal
          workspaceId={workspaceId}
          onClose={() => setShowRepoModal(false)}
          onSaved={handleReposSaved}
        />
      ) : null}
    </>
  );
}
