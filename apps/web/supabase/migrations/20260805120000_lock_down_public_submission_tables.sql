-- Security hardening: the public submission tables (waitlist, skill
-- suggestions) exist in the live project but were never captured in a
-- migration, so nothing guarantees RLS is on. Both are written exclusively by
-- route handlers using the service role (which bypasses RLS). With RLS off,
-- the PUBLIC anon key — shipped to every browser — could read every waitlist
-- email straight off PostgREST.
--
-- Idempotent: `create table if not exists` no-ops where the table already
-- exists, and enabling RLS twice is harmless.

create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.skill_suggestions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null,
  created_at timestamptz not null default now()
);

-- RLS on, no policies: only the service role can touch these tables.
alter table public.waitlist enable row level security;
alter table public.skill_suggestions enable row level security;

-- Belt and braces — revoke any direct grants the anon/authenticated roles may
-- have picked up from the default privileges when the tables were created by
-- hand in the dashboard.
revoke all on table public.waitlist from anon, authenticated;
revoke all on table public.skill_suggestions from anon, authenticated;
