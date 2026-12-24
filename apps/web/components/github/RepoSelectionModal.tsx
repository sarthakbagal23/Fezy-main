"use client";

import { Check, GitFork, Lock, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { getErrorMessage } from "../../lib/api-error";
import { Button } from "../ui/Button";
import { ErrorCard } from "../ui/ErrorCard";
import { Modal } from "../ui/Modal";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";

type Repo = {
  fullName: string;
  name: string;
  owner: string;
  private: boolean;
  description: string | null;
  updatedAt: string;
};

type ReposResponse = {
  repos: Repo[];
  selectedRepos: string[];
  githubLogin: string | null;
};

type RepoSelectionModalProps = {
  workspaceId: string | null;
  onClose: () => void;
  onSaved: (selectedRepos: string[]) => void;
};

export function RepoSelectionModal({
  workspaceId,
  onClose,
  onSaved
}: RepoSelectionModalProps): JSX.Element {
  const { toast } = useToast();
  const [repos, setRepos] = useState<Repo[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadRepos(): Promise<void> {
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams();

        if (workspaceId) {
          params.set("workspaceId", workspaceId);
        }

        const response = await fetch(`/api/auth/github/repos?${params.toString()}`, {
          cache: "no-store"
        });

        if (!response.ok) {
          const payload = (await response.json()) as { error?: string };
          throw new Error(payload.error ?? "Failed to load repositories.");
        }

        const payload = (await response.json()) as ReposResponse;
        setRepos(payload.repos);
        setSelected(new Set(payload.selectedRepos));
      } catch (loadError) {
        setError(getErrorMessage(loadError, "Failed to load repositories."));
      } finally {
        setLoading(false);
      }
    }

    void loadRepos();
  }, [workspaceId]);

  function toggleRepo(fullName: string): void {
    setSelected((current) => {
      const next = new Set(current);

      if (next.has(fullName)) {
        next.delete(fullName);
      } else {
        next.add(fullName);
      }

      return next;
    });
  }

  async function saveSelection(): Promise<void> {
    setSaving(true);

    try {
      const response = await fetch("/api/auth/github/repos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          selectedRepos: Array.from(selected)
        })
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "Failed to save repository selection.");
      }

      toast({ variant: "success", message: "Repositories saved." });
      onSaved(Array.from(selected));
      onClose();
    } catch (saveError) {
      toast({
        variant: "error",
        message: getErrorMessage(saveError, "Failed to save repositories.")
      });
    } finally {
      setSaving(false);
    }
  }

  const filtered = repos.filter(
    (repo) =>
      query.trim() === "" ||
      repo.fullName.toLowerCase().includes(query.toLowerCase()) ||
      (repo.description ?? "").toLowerCase().includes(query.toLowerCase())
  );

  return (
    <Modal
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Skip for now
          </Button>
          <Button loading={saving} onClick={() => void saveSelection()}>
            Save {selected.size > 0 ? `(${selected.size})` : ""}
          </Button>
        </>
      }
      open={true}
      title="Select repositories"
      onClose={onClose}
    >
      <p className="muted">
        Choose the repositories Fezy can access. You can change this at any time.
      </p>

      {error ? (
        <ErrorCard message={error} title="Could not load repositories" />
      ) : loading ? (
        <div className="skeleton-stack">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={48} />
          ))}
        </div>
      ) : (
        <>
          <div className="search-field">
            <Search size={14} />
            <input
              className="input"
              placeholder="Filter repositories..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>

          {filtered.length === 0 ? (
            <p className="muted">No repositories match your filter.</p>
          ) : (
            <div className="repo-list">
              {filtered.map((repo) => {
                const isSelected = selected.has(repo.fullName);

                return (
                  <button
                    className={`repo-row${isSelected ? " repo-row--selected" : ""}`}
                    key={repo.fullName}
                    type="button"
                    onClick={() => toggleRepo(repo.fullName)}
                  >
                    <span className="repo-row__icon">
                      {repo.private ? <Lock size={14} /> : <GitFork size={14} />}
                    </span>
                    <span className="repo-row__info">
                      <strong>{repo.fullName}</strong>
                      {repo.description ? (
                        <span className="muted">{repo.description}</span>
                      ) : null}
                    </span>
                    {isSelected ? (
                      <span className="repo-row__check">
                        <Check size={16} />
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
