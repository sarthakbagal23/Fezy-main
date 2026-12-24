-- Muse-owned email verification codes.
--
-- Signup no longer relies on Supabase's confirmation email: accounts are
-- created unconfirmed via the admin API (which sends nothing), and Muse emails
-- a 6-digit code through Resend instead.
--
-- Only the SHA-256 hash of a code is stored, so a database leak never exposes
-- a usable code.

create table if not exists public.email_otps (
  email text primary key,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  last_sent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists email_otps_expires_at_idx on public.email_otps(expires_at);

-- Touched only by route handlers using the service role. RLS on with no
-- policies means the anon/authenticated keys can never read or write codes.
alter table public.email_otps enable row level security;
