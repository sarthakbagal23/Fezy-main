"use client";

import { WORKSPACE_HEADER_NAME } from "@muse/shared";
import { AlertTriangle, Globe, Rocket, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FaDesktop } from "react-icons/fa6";
import { getErrorMessage, readApiError } from "../../lib/api-error";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";
import { useWorkspace } from "../workspace/WorkspaceProvider";

type Site = {
  id: string;
  title: string;
  repo: string;
  repoUrl: string | null;
  siteUrl: string | null;
  createdAt: string;
};

function pretty(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/** Sites Fezy built for this workspace. */
export function SitesPage(): JSX.Element {
  const { activeWorkspaceId } = useWorkspace();
  const { toast } = useToast();
  const [sites, setSites] = useState<Site[] | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Site | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const headers: Record<string, string> = {};
    if (activeWorkspaceId) headers[WORKSPACE_HEADER_NAME] = activeWorkspaceId;

    try {
      const res = await fetch("/api/sites", { cache: "no-store", headers });
      const data = (await res.json()) as { sites?: Site[] };
      setSites(data.sites ?? []);
    } catch {
      setSites([]);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    setSites(null);
    void load();
  }, [load]);

  function closeDeleteModal(): void {
    if (deleting) return;
    setPendingDelete(null);
    setDeleteError(null);
  }

  async function confirmDelete(): Promise<void> {
    if (!pendingDelete) return;

    const site = pendingDelete;
    setDeleteError(null);
    setDeleting(true);

    const headers: Record<string, string> = { "content-type": "application/json" };
    if (activeWorkspaceId) headers[WORKSPACE_HEADER_NAME] = activeWorkspaceId;

    try {
      const res = await fetch("/api/sites", {
        method: "DELETE",
        headers,
        body: JSON.stringify({ siteId: site.id })
      });

      if (!res.ok) {
        setDeleteError(await readApiError(res, "Could not delete this site."));
        return;
      }

      // Drop it locally rather than refetching: the list is already correct,
      // and a reload would flash the skeleton for a one-row change.
      setSites((current) => (current ?? []).filter((item) => item.id !== site.id));
      setPendingDelete(null);
      toast({ variant: "success", message: `Removed ${site.title}. Fezy stopped watching it.` });
    } catch (error) {
      setDeleteError(getErrorMessage(error, "Could not delete this site."));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="dashboard-grid">
      <header className="page-hero">
        <div className="page-hero__text">
          <h1>Sites</h1>
          <p>
            {sites === null
              ? "Loading…"
              : sites.length === 0
                ? "Nothing built yet."
                : `${sites.length} site${sites.length === 1 ? "" : "s"} Fezy built.`}
          </p>
        </div>
      </header>

      {sites === null ? (
        <div className="skeleton-stack">
          <Skeleton height={64} />
          <Skeleton height={64} />
        </div>
      ) : sites.length === 0 ? (
        <div className="ui-empty">
          <span aria-hidden="true" className="ui-empty__icon">
            <FaDesktop size={42} />
          </span>
          <h3 className="ui-empty__title">No sites yet</h3>
          <p className="ui-empty__description">
            Fezy can build and deploy a site for you in under a minute.
          </p>
          <div className="ui-empty__action">
            <Link
              className="ui-btn ui-btn--primary ui-btn--md"
              href="/dashboard/agent?prompt=Build+me+a+landing+page"
            >
              <Rocket size={15} /> Build a site
            </Link>
          </div>
        </div>
      ) : (
        <div className="sites-list">
          {sites.map((site) => {
            const href = site.siteUrl ?? site.repoUrl ?? "#";
            return (
              <div className="site-row" key={site.id}>
                <a className="site-row__link" href={href} rel="noreferrer" target="_blank">
                  <Globe className="site-row__icon" size={17} />
                  <span className="site-row__text">
                    <span className="site-row__title">{site.title}</span>
                    <span className="site-row__url">
                      {site.siteUrl ? pretty(site.siteUrl) : `${site.repo} — not deployed`}
                    </span>
                  </span>
                  <span className="site-row__when">
                    {new Date(site.createdAt).toLocaleDateString()}
                  </span>
                </a>
                <button
                  aria-label={`Delete ${site.title}`}
                  className="site-row__delete"
                  title="Delete site"
                  type="button"
                  onClick={() => {
                    setDeleteError(null);
                    setPendingDelete(site);
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={pendingDelete !== null} title="Delete this site?" onClose={closeDeleteModal}>
        <div className="danger-confirm">
          <div className="danger-confirm__warning">
            <AlertTriangle size={16} />
            <span>
              Fezy will stop monitoring <strong>{pendingDelete?.title}</strong> and clear the
              issues it reported. Your GitHub repo and Vercel deployment are not touched —
              delete those where they live.
            </span>
          </div>

          {pendingDelete?.siteUrl ? (
            <p className="muted">{pretty(pendingDelete.siteUrl)}</p>
          ) : null}

          {deleteError ? (
            <p className="auth2-error" role="alert">
              {deleteError}
            </p>
          ) : null}

          <div className="button-row">
            <Button loading={deleting} variant="danger" onClick={() => void confirmDelete()}>
              <Trash2 size={14} /> Delete site
            </Button>
            <Button disabled={deleting} variant="ghost" onClick={closeDeleteModal}>
              Cancel
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
