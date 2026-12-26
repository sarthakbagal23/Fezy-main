-- LinkedIn posting: a new connection provider and a queue of posts the user
-- approved to go out later. Nothing is ever inserted here without an explicit
-- approval tap in the app (the API refuses requests without `approved: true`).

alter table public.connections drop constraint if exists connections_provider_check;
alter table public.connections
  add constraint connections_provider_check
  check (provider in ('github','supabase','vercel','google-calendar','linkedin'));

create table if not exists public.scheduled_posts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_by uuid not null,
  provider text not null check (provider in ('linkedin')),
  text text not null check (char_length(text) <= 3000),
  carousel jsonb,
  scheduled_for timestamptz not null,
  status text not null default 'pending' check (status in ('pending','posting','posted','failed','cancelled')),
  posted_at timestamptz,
  post_url text,
  error text,
  created_at timestamptz not null default now()
);

create index if not exists scheduled_posts_due_idx
  on public.scheduled_posts (scheduled_for) where status = 'pending';
create index if not exists scheduled_posts_workspace_idx
  on public.scheduled_posts (workspace_id, created_at desc);

-- Server-side only (service role). No policies = no direct client access.
alter table public.scheduled_posts enable row level security;
