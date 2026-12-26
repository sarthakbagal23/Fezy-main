"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { SupabaseConnectionPanel } from "../connections/SupabaseConnectionPanel";
import { VercelConnectionPanel } from "../connections/VercelConnectionPanel";
import { GitHubConnectionPanel } from "../github/GitHubConnectionPanel";
import { useToast } from "../ui/Toast";
import { useWorkspace } from "../workspace/WorkspaceProvider";
import { DangerZone } from "./DangerZone";
import { AgentKeyPanel } from "./AgentKeyPanel";
import { LinkedInConnectionPanel } from "../connections/LinkedInConnectionPanel";
import { BrandPanel } from "./BrandPanel";
import { CheckinSettings } from "./CheckinSettings";
import { AppearancePanel } from "./AppearancePanel";
import { ReplayIntro } from "./ReplayIntro";

export function SettingsPanel(): JSX.Element {
  const { toast } = useToast();
  const { activeWorkspaceId, refreshWorkspaces } = useWorkspace();
  const searchParams = useSearchParams();

  // Detect OAuth redirect results
  const githubParam = searchParams.get("github");
  const supabaseParam = searchParams.get("supabase");
  const vercelParam = searchParams.get("vercel");
  const googleParam = searchParams.get("google");
  const linkedinParam = searchParams.get("linkedin");
  const openRepoSelection = searchParams.get("selectRepos") === "1";
  const openProjectSelection = searchParams.get("selectProject") === "1";

  useEffect(() => {
    if (githubParam === "denied") {
      toast({ variant: "info", message: "GitHub authorization was cancelled." });
    } else if (githubParam === "error") {
      toast({ variant: "error", message: "GitHub authorization failed. Please try again." });
    }

    if (supabaseParam === "denied") {
      toast({ variant: "info", message: "Supabase authorization was cancelled." });
    } else if (supabaseParam === "error") {
      toast({ variant: "error", message: "Supabase authorization failed. Please try again." });
    }

    if (vercelParam === "denied") {
      toast({ variant: "info", message: "Vercel authorization was cancelled." });
    } else if (vercelParam === "error") {
      toast({ variant: "error", message: "Vercel authorization failed. Please try again." });
    }

    if (linkedinParam === "connected") {
      toast({ variant: "success", message: "LinkedIn connected." });
    } else if (linkedinParam === "denied") {
      toast({ variant: "info", message: "LinkedIn authorization was cancelled." });
    } else if (linkedinParam === "unconfigured") {
      toast({ variant: "error", message: "LinkedIn isn't set up on this server yet." });
    } else if (linkedinParam === "error") {
      toast({ variant: "error", message: "LinkedIn authorization failed. Please try again." });
    }

    if (googleParam === "connected") {
      toast({ variant: "success", message: "Google Calendar connected." });
    } else if (googleParam === "denied") {
      toast({ variant: "info", message: "Google Calendar authorization was cancelled." });
    } else if (googleParam === "error") {
      toast({ variant: "error", message: "Google Calendar authorization failed. Please try again." });
    }
  }, [githubParam, supabaseParam, vercelParam, googleParam, linkedinParam, toast]);

  // OAuth callbacks create the connection on the server and return to this
  // same page. Refresh the workspace context as well as the individual cards
  // so a stale cookie or first-account race cannot leave them in Connect mode.
  useEffect(() => {
    if (
      githubParam === "connected" ||
      supabaseParam === "connected" ||
      vercelParam === "connected" ||
      googleParam === "connected" ||
      linkedinParam === "connected"
    ) {
      void refreshWorkspaces();
    }
  }, [githubParam, googleParam, linkedinParam, refreshWorkspaces, supabaseParam, vercelParam]);

  return (
    <div className="dashboard-grid settings-page">
      <header className="page-hero">
        <div className="page-hero__text">
          <h1>Settings</h1>
          <p>Manage the tools Fezy can use for this workspace.</p>
        </div>
      </header>

      <section className="settings-group" aria-labelledby="appearance-title">
        <div className="settings-group__head">
          <h2 id="appearance-title">Appearance</h2>
        </div>

        <div className="settings-group__items">
          <AppearancePanel />
        </div>
      </section>

      <section className="integrations-section" aria-labelledby="integrations-title">
        <div className="integrations-section__intro">
          <h2 id="integrations-title">Integrations</h2>
        </div>

        <div className="integrations-list">
          {/* GitHub OAuth connection — no manual token entry */}
          <GitHubConnectionPanel
            openRepoSelection={openRepoSelection && githubParam === "connected"}
            refreshKey={githubParam}
            workspaceId={activeWorkspaceId}
          />

          {/* Supabase connection — enables Database Watcher */}
          <SupabaseConnectionPanel
            openProjectSelection={openProjectSelection && supabaseParam === "connected"}
            refreshKey={supabaseParam}
            workspaceId={activeWorkspaceId}
          />

          {/* Vercel connection — enables Site Launcher deploys */}
          <VercelConnectionPanel
            openProjectSelection={openProjectSelection && vercelParam === "connected"}
            refreshKey={vercelParam}
            workspaceId={activeWorkspaceId}
          />

          {/* LinkedIn — lets Fezy post after you approve a preview */}
          <LinkedInConnectionPanel refreshKey={linkedinParam} workspaceId={activeWorkspaceId} />

          {/* Google Calendar (Calendar Scout) is parked — see PARKED_SKILLS in
              lib/skills/registry.ts. Re-add <GoogleCalendarConnectionPanel />
              here when it comes back. */}
        </div>
      </section>

      <BrandPanel />

      <CheckinSettings />

      <section className="settings-group" aria-labelledby="ai-provider-title">
        <div className="settings-group__head">
          <h2 id="ai-provider-title">AI provider</h2>
          <p>Choose whether to use personal Groq and Fish Audio keys for your own requests.</p>
        </div>

        <div className="settings-group__items">
          <AgentKeyPanel />
        </div>
      </section>

      <section className="settings-group">
        <div className="settings-group__head">
          <h2>Workspace</h2>
        </div>

        <div className="settings-group__items">
          <ReplayIntro />
        </div>
      </section>

      <section className="settings-group settings-group--danger">

        <div className="settings-group__items">
          <DangerZone />
        </div>
      </section>
    </div>
  );
}
