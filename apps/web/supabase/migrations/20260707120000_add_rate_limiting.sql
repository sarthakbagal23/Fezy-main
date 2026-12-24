-- Rate limiting + IP banning for public, unauthenticated submission endpoints
-- (waitlist + skill suggestions). Prevents spamming the database with entries.
--
-- Rules: an IP may submit up to N times per calendar day (UTC). The submission
-- that exceeds the limit gets the IP added to banned_ips, and every request
-- from a banned IP is rejected thereafter.

-- Per-IP, per-day request counter.
create table if not exists public.ip_rate_limits (
  ip text not null,
  day date not null,
  count integer not null default 0,
  primary key (ip, day)
);

create index if not exists ip_rate_limits_day_idx on public.ip_rate_limits(day);

-- Permanently banned IPs.
create table if not exists public.banned_ips (
  ip text primary key,
  reason text,
  banned_at timestamptz not null default now()
);

-- These tables are only ever touched by the service role (from route handlers).
-- Enable RLS with no policies so the anon/authenticated keys can't read or write them.
alter table public.ip_rate_limits enable row level security;
alter table public.banned_ips enable row level security;

-- Atomically check the ban list, increment today's counter, and ban on overflow.
-- Returns 'ok' when the request is allowed, or 'banned' when it must be rejected.
create or replace function public.enforce_ip_rate_limit(p_ip text, p_limit integer)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if exists (select 1 from public.banned_ips where ip = p_ip) then
    return 'banned';
  end if;

  insert into public.ip_rate_limits (ip, day, count)
  values (p_ip, (now() at time zone 'utc')::date, 1)
  on conflict (ip, day)
  do update set count = public.ip_rate_limits.count + 1
  returning count into v_count;

  if v_count > p_limit then
    insert into public.banned_ips (ip, reason)
    values (p_ip, 'Exceeded ' || p_limit || ' submissions in a single day')
    on conflict (ip) do nothing;
    return 'banned';
  end if;

  return 'ok';
end;
$$;
