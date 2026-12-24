-- Public routes are rate-limited in short windows rather than permanently
-- banning an address. Permanent IP bans are unsafe for shared mobile, office,
-- school, and carrier NAT networks.
create table if not exists public.public_rate_limit_buckets (
  ip text not null,
  bucket text not null check (bucket in ('signup', 'otp_verify', 'suggestion')),
  window_start timestamptz not null,
  count integer not null default 0 check (count >= 0),
  primary key (ip, bucket, window_start)
);

create index if not exists public_rate_limit_buckets_window_idx
  on public.public_rate_limit_buckets (window_start);

alter table public.public_rate_limit_buckets enable row level security;

create or replace function public.enforce_public_rate_limit(
  p_ip text,
  p_bucket text,
  p_limit integer,
  p_window_seconds integer default 600
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window_start timestamptz;
  v_window_end timestamptz;
  v_count integer;
begin
  if p_ip = '' or p_limit < 1 or p_window_seconds < 60 or p_window_seconds > 86400 then
    raise exception 'Invalid public rate-limit arguments';
  end if;

  if p_bucket not in ('signup', 'otp_verify', 'suggestion') then
    raise exception 'Unknown public rate-limit bucket';
  end if;

  v_window_start := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_window_end := v_window_start + make_interval(secs => p_window_seconds);

  insert into public.public_rate_limit_buckets (ip, bucket, window_start, count)
  values (p_ip, p_bucket, v_window_start, 1)
  on conflict (ip, bucket, window_start)
  do update set count = public.public_rate_limit_buckets.count + 1
  returning count into v_count;

  return jsonb_build_object(
    'allowed', v_count <= p_limit,
    'remaining', greatest(p_limit - v_count, 0),
    'reset_at', v_window_end
  );
end;
$$;

revoke execute on function public.enforce_public_rate_limit(text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.enforce_public_rate_limit(text, text, integer, integer)
  to service_role;
