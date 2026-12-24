-- Build-first onboarding: sites Muse created, resumable onboarding progress,
-- and step-level onboarding analytics.
--
-- Every reader of these objects fails open (see lib/sites.ts and
-- lib/onboarding.ts), so the app keeps working until this is applied.

-- ── Sites Muse built ────────────────────────────────────────────────────────
-- Before this, a site created by Site Launcher left no trace in the backend:
-- Guardian watches the *connected* Vercel project, so a site created during
-- onboarding was never monitored. Recording it here is what lets Guardian
-- watch the thing the user just made.
create table if not exists public.sites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null,
  idea text,
  repo text not null,
  repo_url text,
  site_url text,
  vercel_project_id text,
  created_at timestamptz not null default now(),
  unique (workspace_id, repo)
);

create index if not exists sites_workspace_id_idx on public.sites(workspace_id);

-- ── Onboarding progress ─────────────────────────────────────────────────────
-- A user who drops mid-flow (or whose OAuth redirect bounces them out) resumes
-- where they left off instead of restarting. Shape is owned by the client; the
-- server only persists it.
alter table public.workspaces
  add column if not exists onboarding_state jsonb not null default '{}'::jsonb;

-- ── Onboarding analytics ────────────────────────────────────────────────────
-- Step-level funnel events. Without these there is no way to know where people
-- drop out, which is most of the reason for shipping the flow.
create table if not exists public.onboarding_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  step text not null,
  event text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists onboarding_events_workspace_id_idx
  on public.onboarding_events(workspace_id);
create index if not exists onboarding_events_created_at_idx
  on public.onboarding_events(created_at);

-- ── RLS (same owner-scoped pattern as the rest of the schema) ────────────────
-- The backend uses the service role, which bypasses RLS; these are
-- defense-in-depth for the anon/authenticated keys.
alter table public.sites enable row level security;
alter table public.onboarding_events enable row level security;

create policy "Owners can read workspace sites"
  on public.sites
  for select
  using (public.is_workspace_owner(workspace_id));

create policy "Owners can insert workspace sites"
  on public.sites
  for insert
  with check (public.is_workspace_owner(workspace_id));

create policy "Owners can update workspace sites"
  on public.sites
  for update
  using (public.is_workspace_owner(workspace_id))
  with check (public.is_workspace_owner(workspace_id));

create policy "Owners can delete workspace sites"
  on public.sites
  for delete
  using (public.is_workspace_owner(workspace_id));

-- Events are write-mostly telemetry; owners may read their own.
create policy "Owners can read workspace onboarding events"
  on public.onboarding_events
  for select
  using (public.is_workspace_owner(workspace_id));

create policy "Owners can insert workspace onboarding events"
  on public.onboarding_events
  for insert
  with check (public.is_workspace_owner(workspace_id));
