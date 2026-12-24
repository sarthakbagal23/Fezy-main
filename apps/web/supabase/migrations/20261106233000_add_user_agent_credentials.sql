-- Personal model-provider credentials are deliberately user-scoped rather
-- than workspace-scoped: a collaborator should never spend another member's
-- provider credits just because they share a workspace.
create table if not exists public.agent_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  provider text not null default 'groq' check (provider in ('groq')),
  encrypted_api_key text not null,
  -- A non-secret display hint, e.g. gsk_••••abcd. This lets Settings confirm
  -- which key is active without decrypting or returning the key itself.
  key_hint text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.agent_credentials enable row level security;

create policy "Users can read their own agent credentials"
  on public.agent_credentials
  for select
  using (user_id = auth.uid());

create policy "Users can insert their own agent credentials"
  on public.agent_credentials
  for insert
  with check (user_id = auth.uid());

create policy "Users can update their own agent credentials"
  on public.agent_credentials
  for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "Users can delete their own agent credentials"
  on public.agent_credentials
  for delete
  using (user_id = auth.uid());
