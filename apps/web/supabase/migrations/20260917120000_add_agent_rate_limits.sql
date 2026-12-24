-- Authenticated agent rate limits. These guard the two paid surfaces:
-- intent classification and skill execution. Counters are per account rather
-- than IP-based so one shared network cannot throttle every legitimate user.
-- Buckets are fixed one-minute and UTC-day windows, atomically incremented by
-- the service-role API routes before they call an upstream model or provider.

create table if not exists public.user_rate_limit_buckets (
  user_id uuid not null references auth.users(id) on delete cascade,
  bucket text not null check (bucket in ('agent_minute', 'agent_day', 'task_minute', 'task_day')),
  window_start timestamptz not null,
  count integer not null default 0 check (count >= 0),
  primary key (user_id, bucket, window_start)
);

create index if not exists user_rate_limit_buckets_window_idx
  on public.user_rate_limit_buckets (window_start);

alter table public.user_rate_limit_buckets enable row level security;

-- This function is only called by server routes through the service role.
-- Keep the upsert in Postgres so concurrent browser requests cannot slip past
-- the limit between a read and a write.
create or replace function public.enforce_user_rate_limit(
  p_user_id uuid,
  p_bucket text,
  p_limit integer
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
  if p_limit < 1 then
    raise exception 'Rate limit must be positive';
  end if;

  case p_bucket
    when 'agent_minute', 'task_minute' then
      v_window_start := date_trunc('minute', now());
      v_window_end := v_window_start + interval '1 minute';
    when 'agent_day', 'task_day' then
      v_window_start := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
      v_window_end := v_window_start + interval '1 day';
    else
      raise exception 'Unknown rate limit bucket: %', p_bucket;
  end case;

  insert into public.user_rate_limit_buckets (user_id, bucket, window_start, count)
  values (p_user_id, p_bucket, v_window_start, 1)
  on conflict (user_id, bucket, window_start)
  do update set count = public.user_rate_limit_buckets.count + 1
  returning count into v_count;

  return jsonb_build_object(
    'allowed', v_count <= p_limit,
    'remaining', greatest(p_limit - v_count, 0),
    'reset_at', v_window_end
  );
end;
$$;

-- The function accepts an arbitrary user id, so only backend service-role
-- routes may invoke it. This prevents a browser client from consuming another
-- account's budget by calling the RPC directly.
revoke execute on function public.enforce_user_rate_limit(uuid, text, integer)
  from public, anon, authenticated;
grant execute on function public.enforce_user_rate_limit(uuid, text, integer)
  to service_role;
