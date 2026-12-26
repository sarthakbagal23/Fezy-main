-- Build → launch → measure → learn: visit/click/signup events from Fezy-built
-- sites, the weekly check-in, and a saved brand profile.

alter table public.sites
  add column if not exists tracking_key text;

create unique index if not exists sites_tracking_key_idx
  on public.sites(tracking_key) where tracking_key is not null;

create table if not exists public.site_events (
  id bigint generated always as identity primary key,
  site_id uuid not null references public.sites(id) on delete cascade,
  kind text not null check (kind in ('view', 'click', 'signup')),
  -- Where the visitor came from, e.g. 'instagram' or 'reel' (?ref= on the link).
  source text check (char_length(source) <= 40),
  -- For clicks: the link's destination, without query string.
  target text check (char_length(target) <= 200),
  created_at timestamptz not null default now()
);

create index if not exists site_events_site_time_idx
  on public.site_events(site_id, created_at desc);

-- No policies on purpose: only the backend (service role) reads or writes.
alter table public.site_events enable row level security;

alter table public.workspaces
  add column if not exists checkin_enabled boolean not null default false,
  add column if not exists last_checkin_at timestamptz,
  add column if not exists brand_profile jsonb not null default '{}'::jsonb;
