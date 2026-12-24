-- Workspace-first architecture: User -> Workspace -> Agent, Connections, Tasks

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  slug text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, slug)
);

create table if not exists public.connections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  provider text not null check (provider in ('github', 'supabase', 'vercel')),
  config jsonb not null default '{}'::jsonb,
  status text not null default 'connected' check (status in ('connected', 'disconnected', 'error')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, provider)
);

-- Backfill a default workspace for every user that already has agents or tasks.
insert into public.workspaces (owner_id, name, slug)
select distinct src.owner_id, 'Default', 'default'
from (
  select user_id as owner_id from public.agents
  union
  select user_id as owner_id from public.tasks
) as src
where not exists (
  select 1
  from public.workspaces w
  where w.owner_id = src.owner_id
    and w.slug = 'default'
);

alter table public.agents
  add column if not exists workspace_id uuid references public.workspaces(id) on delete cascade;

update public.agents a
set workspace_id = w.id
from public.workspaces w
where a.workspace_id is null
  and w.owner_id = a.user_id
  and w.slug = 'default';

alter table public.agents
  alter column workspace_id set not null;

alter table public.tasks
  add column if not exists workspace_id uuid references public.workspaces(id) on delete cascade;

alter table public.tasks
  add column if not exists created_by uuid references auth.users(id) on delete set null;

update public.tasks t
set
  workspace_id = w.id,
  created_by = coalesce(t.created_by, t.user_id)
from public.workspaces w
where t.workspace_id is null
  and w.owner_id = t.user_id
  and w.slug = 'default';

alter table public.tasks
  alter column workspace_id set not null;

create index if not exists workspaces_owner_id_idx on public.workspaces(owner_id);
create index if not exists connections_workspace_id_idx on public.connections(workspace_id);
create index if not exists connections_provider_idx on public.connections(provider);
create index if not exists agents_workspace_id_idx on public.agents(workspace_id);
create index if not exists tasks_workspace_id_idx on public.tasks(workspace_id);
create index if not exists tasks_created_by_idx on public.tasks(created_by);

-- Drop legacy user-scoped policies and columns
drop policy if exists "Users can read their own agents" on public.agents;
drop policy if exists "Users can insert their own agents" on public.agents;
drop policy if exists "Users can update their own agents" on public.agents;
drop policy if exists "Users can delete their own agents" on public.agents;
drop policy if exists "Users can read their own tasks" on public.tasks;
drop policy if exists "Users can insert their own tasks" on public.tasks;
drop policy if exists "Users can update their own tasks" on public.tasks;
drop policy if exists "Users can delete their own tasks" on public.tasks;

alter table public.agents drop column if exists user_id;
alter table public.tasks drop column if exists user_id;

drop index if exists public.agents_user_id_idx;
drop index if exists public.tasks_user_id_idx;

create or replace function public.is_workspace_owner(target_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspaces w
    where w.id = target_workspace_id
      and w.owner_id = auth.uid()
  );
$$;

alter table public.workspaces enable row level security;
alter table public.connections enable row level security;

create policy "Owners can read their workspaces"
  on public.workspaces
  for select
  using (owner_id = auth.uid());

create policy "Owners can insert their workspaces"
  on public.workspaces
  for insert
  with check (owner_id = auth.uid());

create policy "Owners can update their workspaces"
  on public.workspaces
  for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "Owners can delete their workspaces"
  on public.workspaces
  for delete
  using (owner_id = auth.uid());

create policy "Owners can read workspace connections"
  on public.connections
  for select
  using (public.is_workspace_owner(workspace_id));

create policy "Owners can insert workspace connections"
  on public.connections
  for insert
  with check (public.is_workspace_owner(workspace_id));

create policy "Owners can update workspace connections"
  on public.connections
  for update
  using (public.is_workspace_owner(workspace_id))
  with check (public.is_workspace_owner(workspace_id));

create policy "Owners can delete workspace connections"
  on public.connections
  for delete
  using (public.is_workspace_owner(workspace_id));

create policy "Owners can read workspace agents"
  on public.agents
  for select
  using (public.is_workspace_owner(workspace_id));

create policy "Owners can insert workspace agents"
  on public.agents
  for insert
  with check (public.is_workspace_owner(workspace_id));

create policy "Owners can update workspace agents"
  on public.agents
  for update
  using (public.is_workspace_owner(workspace_id))
  with check (public.is_workspace_owner(workspace_id));

create policy "Owners can delete workspace agents"
  on public.agents
  for delete
  using (public.is_workspace_owner(workspace_id));

create policy "Owners can read workspace tasks"
  on public.tasks
  for select
  using (public.is_workspace_owner(workspace_id));

create policy "Owners can insert workspace tasks"
  on public.tasks
  for insert
  with check (public.is_workspace_owner(workspace_id));

create policy "Owners can update workspace tasks"
  on public.tasks
  for update
  using (public.is_workspace_owner(workspace_id))
  with check (public.is_workspace_owner(workspace_id));

create policy "Owners can delete workspace tasks"
  on public.tasks
  for delete
  using (public.is_workspace_owner(workspace_id));

grant execute on function public.is_workspace_owner(uuid) to authenticated;
