"use client";

import { Check, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { getErrorMessage } from "../../lib/api-error";
import { Button } from "../ui/Button";
import { ErrorCard } from "../ui/ErrorCard";
import { Modal } from "../ui/Modal";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";

export type PickerItem = {
  id: string;
  name: string;
  subtitle?: string;
};

type ProjectPickerModalProps = {
  title: string;
  description: string;
  /** Loads the selectable items and the currently selected id (if any). */
  load: () => Promise<{ items: PickerItem[]; selectedId: string | null }>;
  /** Persists the chosen item. */
  save: (item: PickerItem) => Promise<void>;
  onClose: () => void;
  onSaved: (item: PickerItem) => void;
};

/**
 * Single-select project picker used after an OAuth connection is established
 * (Supabase / Vercel). Mirrors the look of the GitHub RepoSelectionModal but
 * only one item can be chosen.
 */
export function ProjectPickerModal({
  title,
  description,
  load,
  save,
  onClose,
  onSaved
}: ProjectPickerModalProps): JSX.Element {
  const { toast } = useToast();
  const [items, setItems] = useState<PickerItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function run(): Promise<void> {
      setLoading(true);
      setError(null);

      try {
        const result = await load();
        if (cancelled) return;
        setItems(result.items);
        setSelectedId(result.selectedId);
      } catch (loadError) {
        if (!cancelled) setError(getErrorMessage(loadError, "Failed to load projects."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
    // load is provided fresh each render by the parent; run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSave(): Promise<void> {
    const chosen = items.find((item) => item.id === selectedId);
    if (!chosen) return;

    setSaving(true);

    try {
      await save(chosen);
      toast({ variant: "success", message: `${chosen.name} connected.` });
      onSaved(chosen);
      onClose();
    } catch (saveError) {
      toast({ variant: "error", message: getErrorMessage(saveError, "Failed to save project.") });
    } finally {
      setSaving(false);
    }
  }

  const filtered = items.filter(
    (item) =>
      query.trim() === "" ||
      item.name.toLowerCase().includes(query.toLowerCase()) ||
      (item.subtitle ?? "").toLowerCase().includes(query.toLowerCase())
  );

  return (
    <Modal
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!selectedId} loading={saving} onClick={() => void handleSave()}>
            Connect
          </Button>
        </>
      }
      open={true}
      title={title}
      onClose={onClose}
    >
      <p className="muted">{description}</p>

      {error ? (
        <ErrorCard message={error} title="Could not load projects" />
      ) : loading ? (
        <div className="skeleton-stack">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={48} />
          ))}
        </div>
      ) : (
        <>
          {items.length > 6 ? (
            <div className="search-field">
              <Search size={14} />
              <input
                className="input"
                placeholder="Filter projects..."
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
          ) : null}

          {filtered.length === 0 ? (
            <p className="muted">No projects found.</p>
          ) : (
            <div className="repo-list">
              {filtered.map((item) => {
                const isSelected = item.id === selectedId;

                return (
                  <button
                    className={`repo-row${isSelected ? " repo-row--selected" : ""}`}
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                  >
                    <span className="repo-row__info">
                      <strong>{item.name}</strong>
                      {item.subtitle ? <span className="muted">{item.subtitle}</span> : null}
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
