-- Track first-run onboarding completion per workspace.

alter table public.workspaces
  add column if not exists onboarding_completed_at timestamptz;

-- Existing users who already paired an agent shouldn't be re-onboarded:
-- mark their workspaces complete.
update public.workspaces w
set onboarding_completed_at = now()
where w.onboarding_completed_at is null
  and exists (
    select 1 from public.agents a where a.workspace_id = w.id
  );
