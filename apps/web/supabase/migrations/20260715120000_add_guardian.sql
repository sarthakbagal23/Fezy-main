-- Guardian layer: monitoring findings, Web Push subscriptions, and per-workspace
-- notification settings.

-- ── Findings ────────────────────────────────────────────────────────────────
-- One row per finding identity (workspace, check, resource). The agent reports
-- a full snapshot each monitor tick; the backend reconciles into this table.
create table if not exists public.findings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  check_id text not null,
  severity text not null check (severity in ('critical', 'warning', 'info')),
  title text not null,
  detail text not null,
  resource text not null,
  remediation jsonb,
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  resolved_at timestamptz,
  unique (workspace_id, check_id, resource)
);

create index if not exists findings_workspace_id_idx on public.findings(workspace_id);
create index if not exists findings_status_idx on public.findings(status);

-- ── Web Push subscriptions ──────────────────────────────────────────────────
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  endpoint text not null,
  keys jsonb not null,
  created_at timestamptz not null default now(),
  unique (workspace_id, endpoint)
);

create index if not exists push_subscriptions_workspace_id_idx
  on public.push_subscriptions(workspace_id);

-- ── Per-workspace notification settings ─────────────────────────────────────
-- Severity threshold: notify on findings at or above this level.
-- guardian_last_email_at throttles the email fallback (one per 15 min).
alter table public.workspaces
  add column if not exists guardian_notify_severity text not null default 'critical'
    check (guardian_notify_severity in ('critical', 'warning', 'info'));

alter table public.workspaces
  add column if not exists guardian_last_email_at timestamptz;

-- When the monitor last reported in (even with zero findings) — powers the
-- "last checked" line in the Guardian empty state.
alter table public.workspaces
  add column if not exists guardian_last_checked_at timestamptz;

-- ── RLS (same owner-scoped pattern as the rest of the schema) ────────────────
-- The backend uses the service role (which bypasses RLS); these policies are
-- defense-in-depth for the anon/authenticated keys.
alter table public.findings enable row level security;
alter table public.push_subscriptions enable row level security;

create policy "Owners can read workspace findings"
  on public.findings
  for select
  using (public.is_workspace_owner(workspace_id));

create policy "Owners can insert workspace findings"
  on public.findings
  for insert
  with check (public.is_workspace_owner(workspace_id));

create policy "Owners can update workspace findings"
  on public.findings
  for update
  using (public.is_workspace_owner(workspace_id))
  with check (public.is_workspace_owner(workspace_id));

create policy "Owners can delete workspace findings"
  on public.findings
  for delete
  using (public.is_workspace_owner(workspace_id));

create policy "Owners can read workspace push subscriptions"
  on public.push_subscriptions
  for select
  using (public.is_workspace_owner(workspace_id));

create policy "Owners can insert workspace push subscriptions"
  on public.push_subscriptions
  for insert
  with check (public.is_workspace_owner(workspace_id));

create policy "Owners can delete workspace push subscriptions"
  on public.push_subscriptions
  for delete
  using (public.is_workspace_owner(workspace_id));
