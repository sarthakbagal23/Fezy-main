"use client";

import { Check, ChevronDown, ChevronRight, File, FolderGit2, GitCommit, Rocket } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getErrorMessage } from "../../lib/api-error";
import { runTask } from "../../lib/tasks";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { EmptyState } from "../ui/EmptyState";
import { ErrorCard } from "../ui/ErrorCard";
import { Modal } from "../ui/Modal";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";
import { useWorkspace } from "../workspace/WorkspaceProvider";

type CommitItem = {
  sha: string;
  message: string;
  author: string;
  date: string;
};

type DeployStatus = {
  status: string;
  url?: string;
  createdAt?: string;
  available?: boolean;
};

type FileTreeItem = {
  path: string;
  type: "file" | "dir";
};

type FileContent = {
  path: string;
  content: string;
  sha?: string;
};

function parseRepo(value: string): { owner: string; repo: string } | null {
  const [owner, repo] = value.split("/").map((part) => part.trim());
  return owner && repo ? { owner, repo } : null;
}

function commitsFromData(data: unknown): CommitItem[] {
  if (!data || typeof data !== "object" || !("commits" in data)) {
    return [];
  }

  const commits = (data as { commits: unknown }).commits;

  if (!Array.isArray(commits)) {
    return [];
  }

  return commits.slice(0, 10).map((commit) => {
    const item = commit as Partial<CommitItem>;
    return {
      sha: String(item.sha ?? ""),
      message: String(item.message ?? ""),
      author: String(item.author ?? "Unknown"),
      date: String(item.date ?? "")
    };
  });
}

function deployFromData(data: unknown): DeployStatus | null {
  if (!data || typeof data !== "object") {
    return null;
  }

  const item = data as Partial<DeployStatus> & { deploymentUrl?: string; created_at?: string };

  if ("available" in item && item.available === false) {
    return { available: false, status: "Unavailable" };
  }

  return {
    status: String(item.status ?? "Unknown"),
    url: item.url ?? item.deploymentUrl,
    createdAt: item.createdAt ?? item.created_at,
    available: true
  };
}

function filesFromData(data: unknown): FileTreeItem[] {
  if (!data || typeof data !== "object") {
    return [];
  }

  const source =
    "tree" in data
      ? (data as { tree: unknown }).tree
      : "files" in data
        ? (data as { files: unknown }).files
        : [];

  if (!Array.isArray(source)) {
    return [];
  }

  return source.map((file) => {
    const item = file as { path?: string; type?: string };

    return {
      path: String(item.path ?? ""),
      type: item.type === "dir" || item.type === "tree" ? "dir" : "file"
    } satisfies FileTreeItem;
  });
}

function fileContentFromData(data: unknown, path: string): FileContent {
  if (!data || typeof data !== "object") {
    return { path, content: "" };
  }

  const item = data as Partial<FileContent>;
  return {
    path: String(item.path ?? path),
    content: String(item.content ?? ""),
    sha: item.sha
  };
}

function relativeTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  const seconds = Math.max(1, Math.floor((Date.now() - date.getTime()) / 1000));

  if (seconds < 60) {
    return `${seconds}s ago`;
  }

  const minutes = Math.floor(seconds / 60);

  if (minutes < 60) {
    return `${minutes}m ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours}h ago`;
  }

  return `${Math.floor(hours / 24)}d ago`;
}

function truncate(value: string, length: number): string {
  return value.length > length ? `${value.slice(0, length - 3)}...` : value;
}

function deployBadgeVariant(status: string): "success" | "danger" | "warning" | "default" {
  const normalized = status.toLowerCase();

  if (normalized.includes("ready") || normalized.includes("success")) {
    return "success";
  }

  if (normalized.includes("error") || normalized.includes("fail")) {
    return "danger";
  }

  if (normalized.includes("build") || normalized.includes("queue")) {
    return "warning";
  }

  return "default";
}

export function CodebasePatcherPage(): JSX.Element {
  const { toast } = useToast();
  const { activeWorkspaceId, workspaceHeaders } = useWorkspace();
  const [repoInput, setRepoInput] = useState("");
  const [repoRef, setRepoRef] = useState<{ owner: string; repo: string } | null>(null);
  const [connectedRepos, setConnectedRepos] = useState<string[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(true);
  const [commits, setCommits] = useState<CommitItem[]>([]);
  const [deployStatus, setDeployStatus] = useState<DeployStatus | null>(null);
  const [files, setFiles] = useState<FileTreeItem[]>([]);
  const [selectedFile, setSelectedFile] = useState<FileContent | null>(null);
  const [editedContent, setEditedContent] = useState("");
  const [commitMessage, setCommitMessage] = useState("");
  const [showFiles, setShowFiles] = useState(false);
  const [confirmRedeploy, setConfirmRedeploy] = useState(false);
  const [loadingRepo, setLoadingRepo] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [loadingFile, setLoadingFile] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDeployStatus = useCallback(async () => {
    const result = await runTask(
      "codebase-patcher",
      "get_deploy_status",
      {},
      activeWorkspaceId ?? undefined
    );

    if (!result.success) {
      throw new Error(result.error ?? result.message ?? "Failed to load deploy status.");
    }

    const nextStatus = deployFromData(result.data);
    setDeployStatus(nextStatus);
    return nextStatus;
  }, [activeWorkspaceId]);

  const loadCommits = useCallback(async (owner: string, repo: string) => {
    const result = await runTask(
      "codebase-patcher",
      "get_commits",
      { owner, repo },
      activeWorkspaceId ?? undefined
    );

    if (!result.success) {
      throw new Error(result.error ?? result.message ?? "Failed to load commits.");
    }

    setCommits(commitsFromData(result.data));
  }, [activeWorkspaceId]);

  // The repos the user picked when connecting GitHub — no manual typing.
  useEffect(() => {
    let cancelled = false;

    async function loadConnectedRepos(): Promise<void> {
      try {
        const query = activeWorkspaceId
          ? `?workspaceId=${encodeURIComponent(activeWorkspaceId)}`
          : "";
        const response = await fetch(`/api/auth/github/repos${query}`, {
          cache: "no-store",
          headers: workspaceHeaders()
        });

        if (!response.ok || cancelled) {
          return;
        }

        const payload = (await response.json()) as { selectedRepos?: string[] };
        const selected = Array.isArray(payload.selectedRepos) ? payload.selectedRepos : [];

        if (cancelled) return;

        setConnectedRepos(selected);

        // With a single connected repo there is nothing to choose — open it.
        if (selected.length === 1) {
          void loadRepo(selected[0]);
        }
      } catch {
        // Leave the picker empty; the connect prompt covers this case.
      } finally {
        if (!cancelled) setLoadingRepos(false);
      }
    }

    void loadConnectedRepos();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkspaceId]);

  async function loadRepo(fullName: string): Promise<void> {
    const parsed = parseRepo(fullName);

    if (!parsed) {
      setError("That repository name looks malformed.");
      return;
    }

    setRepoInput(fullName);
    setLoadingRepo(true);
    setError(null);
    setRepoRef(parsed);
    setFiles([]);
    setSelectedFile(null);

    try {
      await Promise.all([loadCommits(parsed.owner, parsed.repo), loadDeployStatus()]);
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Failed to load repository."));
    } finally {
      setLoadingRepo(false);
    }
  }

  async function browseFiles(): Promise<void> {
    if (!repoRef) {
      return;
    }

    setShowFiles(true);
    setLoadingFiles(true);

    try {
      const result = await runTask(
        "codebase-patcher",
        "get_file_tree",
        repoRef,
        activeWorkspaceId ?? undefined
      );

      if (!result.success) {
        throw new Error(result.error ?? result.message ?? "Failed to load files.");
      }

      setFiles(filesFromData(result.data));
    } catch (loadError) {
      toast({
        variant: "error",
        message: getErrorMessage(loadError, "Failed to load files.")
      });
    } finally {
      setLoadingFiles(false);
    }
  }

  async function openFile(path: string): Promise<void> {
    if (!repoRef) {
      return;
    }

    setLoadingFile(true);

    try {
      const result = await runTask(
        "codebase-patcher",
        "get_file_content",
        { ...repoRef, path },
        activeWorkspaceId ?? undefined
      );

      if (!result.success) {
        throw new Error(result.error ?? result.message ?? "Failed to load file.");
      }

      const file = fileContentFromData(result.data, path);
      setSelectedFile(file);
      setEditedContent(file.content);
      setCommitMessage("");
    } catch (loadError) {
      toast({
        variant: "error",
        message: getErrorMessage(loadError, "Failed to load file.")
      });
    } finally {
      setLoadingFile(false);
    }
  }

  async function triggerRedeploy(): Promise<void> {
    setDeploying(true);
    setConfirmRedeploy(false);

    try {
      const result = await runTask(
        "codebase-patcher",
        "trigger_redeploy",
        {},
        activeWorkspaceId ?? undefined
      );

      if (!result.success) {
        throw new Error(result.error ?? result.message ?? "Redeploy failed.");
      }

      toast({ variant: "success", message: "Redeploy triggered." });
      await pollDeployForResult();
    } catch (deployError) {
      toast({
        variant: "error",
        message: getErrorMessage(deployError, "Redeploy failed.")
      });
    } finally {
      setDeploying(false);
    }
  }

  async function pollDeployForResult(): Promise<void> {
    const startedAt = Date.now();

    while (Date.now() - startedAt < 60000) {
      const status = await loadDeployStatus();

      if (status && !status.status.toLowerCase().includes("build")) {
        return;
      }

      await new Promise((resolve) => window.setTimeout(resolve, 5000));
    }
  }

  async function commitFile(): Promise<void> {
    if (!repoRef || !selectedFile) {
      return;
    }

    setCommitting(true);

    try {
      const result = await runTask(
        "codebase-patcher",
        "commit_file",
        {
          ...repoRef,
          path: selectedFile.path,
          content: editedContent,
          message: commitMessage,
          sha: selectedFile.sha
        },
        activeWorkspaceId ?? undefined
      );

      if (!result.success) {
        throw new Error(result.error ?? result.message ?? "Commit failed.");
      }

      const data = result.data as { commitSha?: string } | undefined;
      toast({
        variant: "success",
        message: `Committed ${data?.commitSha?.slice(0, 7) ?? "changes"}.`
      });
      setSelectedFile(null);
      await pollDeployForResult();
    } catch (commitError) {
      toast({
        variant: "error",
        message: getErrorMessage(commitError, "Commit failed.")
      });
    } finally {
      setCommitting(false);
    }
  }

  useEffect(() => {
    if (repoRef) {
      void loadDeployStatus().catch(() => undefined);
    }
  }, [loadDeployStatus, repoRef]);

  return (
    <div className="dashboard-grid">
      <header className="page-header">
        <div>
          <h1>Codebase Patcher</h1>
          <p className="muted">Edit and deploy your projects remotely.</p>
        </div>
      </header>

      <Card padding="md">
        <div className="section-heading">
          <h2>Repository</h2>
          {connectedRepos.length > 0 ? (
            <Link className="muted repo-picker__manage" href="/dashboard/settings">
              Manage
            </Link>
          ) : null}
        </div>

        {loadingRepos ? (
          <div className="skeleton-stack">
            <Skeleton height={38} />
            <Skeleton height={38} />
          </div>
        ) : connectedRepos.length === 0 ? (
          <EmptyState
            action={
              <Link href="/dashboard/settings">
                <Button>Connect GitHub</Button>
              </Link>
            }
            description="Connect GitHub and select repositories in Settings to browse them here."
            icon={FolderGit2}
            title="No repositories connected"
          />
        ) : (
          <div className="repo-picker">
            {connectedRepos.map((fullName) => {
              const active = repoInput === fullName;
              return (
                <button
                  className={`repo-picker__item${active ? " is-active" : ""}`}
                  disabled={loadingRepo}
                  key={fullName}
                  type="button"
                  onClick={() => void loadRepo(fullName)}
                >
                  <FolderGit2 size={15} />
                  <span className="repo-picker__name">{fullName}</span>
                  {active && repoRef ? <Check size={15} /> : null}
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {error ? (
        <ErrorCard
          message={error}
          title="Could not load repository"
          onRetry={repoInput ? () => void loadRepo(repoInput) : undefined}
        />
      ) : null}

      {!repoRef && !loadingRepo && !error && connectedRepos.length > 0 ? (
        <Card padding="md">
          <EmptyState
            description="Choose a repository above to browse commits, files, and deployments."
            icon={FolderGit2}
            title="No repository selected"
          />
        </Card>
      ) : null}

      {repoRef ? (
        <>
          <section className="two-column">
            <Card padding="md">
              <div className="section-heading">
                <h2>Recent Activity</h2>
                <GitCommit size={18} />
              </div>
              {loadingRepo ? (
                <div className="skeleton-stack">
                  <Skeleton height={16} />
                  <Skeleton height={16} />
                  <Skeleton height={16} />
                </div>
              ) : commits.length === 0 ? (
                <EmptyState
                  description="This repository has no recent commits to show."
                  icon={GitCommit}
                  title="No commits found"
                />
              ) : (
                <div className="list-stack">
                  {commits.map((commit) => (
                    <div className="commit-row" key={commit.sha}>
                      <div>
                        <strong>{truncate(commit.message, 60)}</strong>
                        <p className="muted">
                          {commit.author} · {relativeTime(commit.date)}
                        </p>
                      </div>
                      <Badge>{commit.sha.slice(0, 7)}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card padding="md">
              <div className="section-heading">
                <h2>Deploy Status</h2>
                <Rocket size={18} />
              </div>
              {deployStatus?.available === false ? (
                <EmptyState
                  description="Add a Vercel project ID in agent credentials to track deployments."
                  icon={Rocket}
                  title="Deploy tracking unavailable"
                />
              ) : (
                <>
                  <Badge variant={deployBadgeVariant(deploying ? "Building" : deployStatus?.status ?? "")}>
                    {deploying ? "Deploying" : deployStatus?.status ?? "Unknown"}
                  </Badge>
                  {deployStatus?.url ? (
                    <p>
                      <a
                        className="text-link"
                        href={
                          deployStatus.url.startsWith("http")
                            ? deployStatus.url
                            : `https://${deployStatus.url}`
                        }
                        rel="noreferrer"
                        target="_blank"
                      >
                        {deployStatus.url}
                      </a>
                    </p>
                  ) : null}
                  <p className="muted">
                    {deployStatus?.createdAt ? relativeTime(deployStatus.createdAt) : "No deployment time"}
                  </p>
                  <Button variant="secondary" onClick={() => setConfirmRedeploy(true)}>
                    Trigger Redeploy
                  </Button>
                </>
              )}
            </Card>
          </section>

          <Card padding="md">
            <Button variant="secondary" onClick={() => void browseFiles()}>
              {showFiles ? <ChevronDown size={16} /> : <ChevronRight size={16} />} Browse Files
            </Button>

            {showFiles ? (
              selectedFile ? (
                <div className="editor-panel">
                  <p className="breadcrumb">{selectedFile.path}</p>
                  <textarea
                    className="code-editor"
                    value={editedContent}
                    onChange={(event) => setEditedContent(event.target.value)}
                  />
                  <input
                    className="input"
                    placeholder="Commit message"
                    value={commitMessage}
                    onChange={(event) => setCommitMessage(event.target.value)}
                  />
                  <div className="ui-modal__footer" style={{ padding: 0 }}>
                    <Button variant="secondary" onClick={() => setSelectedFile(null)}>
                      Cancel
                    </Button>
                    <Button
                      disabled={!commitMessage.trim()}
                      loading={committing}
                      onClick={() => void commitFile()}
                    >
                      Commit & Push
                    </Button>
                  </div>
                </div>
              ) : loadingFiles || loadingFile ? (
                <div className="skeleton-stack">
                  <Skeleton height={16} />
                  <Skeleton height={16} />
                  <Skeleton height={14} width="48%" />
                </div>
              ) : files.length === 0 ? (
                <EmptyState
                  description="No files were returned for this repository."
                  icon={File}
                  title="No files found"
                />
              ) : (
                <div className="file-list">
                  {files.map((file) => (
                    <button
                      className="file-row"
                      disabled={file.type === "dir"}
                      key={file.path}
                      type="button"
                      onClick={() => void openFile(file.path)}
                    >
                      <File size={16} />
                      <span>{file.path}</span>
                    </button>
                  ))}
                </div>
              )
            ) : null}
          </Card>
        </>
      ) : null}

      <Modal
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmRedeploy(false)}>
              Cancel
            </Button>
            <Button loading={deploying} onClick={() => void triggerRedeploy()}>
              Trigger Redeploy
            </Button>
          </>
        }
        open={confirmRedeploy}
        title="Trigger redeploy?"
        onClose={() => setConfirmRedeploy(false)}
      >
        <p className="muted">Start a new deployment for the current project.</p>
      </Modal>
    </div>
  );
}
