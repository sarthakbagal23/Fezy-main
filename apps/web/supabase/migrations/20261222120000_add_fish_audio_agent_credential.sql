-- Settings now stores two personal provider keys per user: Groq for text and
-- Fish Audio for reel voiceovers. Keep one row per user per provider.
alter table public.agent_credentials
  drop constraint if exists agent_credentials_pkey,
  drop constraint if exists agent_credentials_provider_check;

alter table public.agent_credentials
  add constraint agent_credentials_pkey primary key (user_id, provider),
  add constraint agent_credentials_provider_check check (provider in ('groq', 'fish'));
