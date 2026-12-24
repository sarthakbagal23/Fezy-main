create table if not exists public.agents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  machine_name text not null,
  agent_token text not null unique,
  status text not null default 'offline',
  last_seen timestamptz,
  version text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  agent_id uuid references public.agents(id) on delete set null,
  skill text not null,
  action text not null,
  params jsonb not null default '{}'::jsonb,
  status text not null default 'pending',
  result jsonb,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists agents_user_id_idx on public.agents(user_id);
create index if not exists agents_status_idx on public.agents(status);
create index if not exists tasks_user_id_idx on public.tasks(user_id);
create index if not exists tasks_agent_id_idx on public.tasks(agent_id);
create index if not exists tasks_status_idx on public.tasks(status);

alter table public.agents enable row level security;
alter table public.tasks enable row level security;

create policy "Users can read their own agents"
  on public.agents
  for select
  using (auth.uid() = user_id);

create policy "Users can insert their own agents"
  on public.agents
  for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own agents"
  on public.agents
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own agents"
  on public.agents
  for delete
  using (auth.uid() = user_id);

create policy "Users can read their own tasks"
  on public.tasks
  for select
  using (auth.uid() = user_id);

create policy "Users can insert their own tasks"
  on public.tasks
  for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own tasks"
  on public.tasks
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own tasks"
  on public.tasks
  for delete
  using (auth.uid() = user_id);
