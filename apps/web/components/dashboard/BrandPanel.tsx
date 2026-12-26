"use client";

import { WORKSPACE_HEADER_NAME } from "@muse/shared";
import { type FormEvent, useEffect, useState } from "react";
import { readApiError } from "../../lib/api-error";
import { BRAND_FIELDS, type BrandProfile } from "../../lib/brand";
import { Button } from "../ui/Button";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";
import { useWorkspace } from "../workspace/WorkspaceProvider";
import "./brand-panel.css";

const COPY: Record<keyof BrandProfile, { label: string; placeholder: string }> = {
  productName: { label: "Product name", placeholder: "Peachtree Paws" },
  oneLiner: { label: "What it is, in one line", placeholder: "Dog walking in east Atlanta" },
  audience: { label: "Who it's for", placeholder: "Busy dog owners nearby" },
  tone: { label: "How it should sound", placeholder: "Friendly and plain, a little playful" }
};

type Loaded = { workspaceId: string | null; profile: BrandProfile; available: boolean };

/** The product details Fezy reuses, so nobody has to repeat them in every request. */
export function BrandPanel(): JSX.Element {
  const { activeWorkspaceId } = useWorkspace();
  const { toast } = useToast();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [saving, setSaving] = useState(false);
  // Never show one workspace's words in another's form while switching.
  const current = loaded && loaded.workspaceId === activeWorkspaceId ? loaded : null;

  useEffect(() => {
    let cancelled = false;
    const headers: Record<string, string> = {};
    if (activeWorkspaceId) headers[WORKSPACE_HEADER_NAME] = activeWorkspaceId;

    async function load(): Promise<void> {
      let next: Loaded = { workspaceId: activeWorkspaceId, profile: {}, available: false };
      try {
        const response = await fetch("/api/brand", { cache: "no-store", headers });
        if (response.ok) next = { ...next, ...((await response.json()) as Omit<Loaded, "workspaceId">) };
      } catch {
        // Shown as unavailable, so an empty form can't overwrite a saved profile.
      }
      if (!cancelled) setLoaded(next);
    }

    void load();
    return () => { cancelled = true; };
  }, [activeWorkspaceId]);

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!current) return;

    const headers: Record<string, string> = { "content-type": "application/json" };
    if (activeWorkspaceId) headers[WORKSPACE_HEADER_NAME] = activeWorkspaceId;

    setSaving(true);
    try {
      const response = await fetch("/api/brand", { method: "PUT", headers, body: JSON.stringify(current.profile) });
      if (!response.ok) throw new Error(await readApiError(response, "Couldn't save your product profile."));
      const { profile } = (await response.json()) as { profile: BrandProfile };
      setLoaded((latest) => (latest?.workspaceId === current.workspaceId ? { ...latest, profile } : latest));
      toast({ variant: "success", message: "Saved. Fezy will use this from now on." });
    } catch (error) {
      toast({ variant: "error", message: error instanceof Error ? error.message : "Couldn't save your product profile." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="settings-group" aria-labelledby="brand-title">
      <div className="settings-group__head">
        <h2 id="brand-title">Your product</h2>
        <p>Fezy uses this for new sites, carousels and videos. What you ask for in a message always wins.</p>
      </div>

      <div className="settings-group__items">
        {!current ? (
          <Skeleton height={260} width="100%" />
        ) : !current.available ? (
          <p className="brand-form__hint" role="status">Your product profile isn&rsquo;t available right now.</p>
        ) : (
          <form className="brand-form" onSubmit={(event) => void save(event)}>
            {BRAND_FIELDS.map(({ key, max }) => (
              <div className="brand-form__field" key={key}>
                <label className="conn-panel__label" htmlFor={`brand-${key}`}>{COPY[key].label}</label>
                <input
                  className="conn-panel__input"
                  id={`brand-${key}`}
                  maxLength={max}
                  placeholder={COPY[key].placeholder}
                  type="text"
                  value={current.profile[key] ?? ""}
                  onChange={(event) =>
                    setLoaded({ ...current, profile: { ...current.profile, [key]: event.target.value } })
                  }
                />
              </div>
            ))}
            <div className="brand-form__foot">
              <p className="brand-form__hint">Put prices and numbers in your request, not here.</p>
              <Button loading={saving} size="sm" type="submit">Save</Button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
