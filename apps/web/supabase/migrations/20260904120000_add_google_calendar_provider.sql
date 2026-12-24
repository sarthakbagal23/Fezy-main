-- Google Calendar as a connectable provider (Calendar Scout skill).
--
-- `connections.provider` is guarded by an inline check constraint from the
-- workspaces migration; Postgres names it <table>_<column>_check. Widen it
-- rather than drop it — the column stays closed to unknown providers.
alter table public.connections
  drop constraint if exists connections_provider_check;

alter table public.connections
  add constraint connections_provider_check
  check (provider in ('github', 'supabase', 'vercel', 'google-calendar'));
