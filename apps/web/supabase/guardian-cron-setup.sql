-- ============================================================================
-- Guardian scheduler — Supabase pg_cron (primary trigger)
-- ============================================================================
-- Run this ONCE in the Supabase SQL editor (Dashboard → SQL Editor → New query).
-- It is not a migration: it depends on a secret and on the deployed app URL,
-- so it is environment-specific and intentionally kept out of the migration
-- chain.
--
-- Why not GitHub Actions? Its `schedule` events are best-effort — under load
-- they run late or get skipped entirely, and `*/5` is the most contended
-- schedule there is. pg_cron runs inside your own database and fires reliably.
--
-- The secret is stored in Supabase Vault (encrypted), never inline in the job
-- definition, so `select * from cron.job` can't leak it.
-- ============================================================================

-- 1. Extensions ---------------------------------------------------------------
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 2. Store the secret ---------------------------------------------------------
-- Replace REPLACE_WITH_YOUR_CRON_SECRET with the exact same value as
-- CRON_SECRET in your Vercel environment variables.
--
-- Re-running this is safe: it deletes any previous copy first.
delete from vault.secrets where name = 'guardian_cron_secret';

select vault.create_secret(
  'REPLACE_WITH_YOUR_CRON_SECRET',
  'guardian_cron_secret',
  'Bearer token for POST /api/cron/guardian'
);

-- 3. Schedule the sweep -------------------------------------------------------
-- Unschedule first so this whole script is idempotent.
select cron.unschedule('guardian-sweep')
where exists (select 1 from cron.job where jobname = 'guardian-sweep');

select cron.schedule(
  'guardian-sweep',
  '*/5 * * * *',
  $$
  select net.http_get(
    url := 'https://usemuse.dev/api/cron/guardian',
    headers := jsonb_build_object(
      'Authorization',
      'Bearer ' || (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'guardian_cron_secret'
      )
    ),
    -- The sweep is sequential across workspaces; allow the full function
    -- window rather than pg_net's 5s default.
    timeout_milliseconds := 60000
  );
  $$
);

-- ============================================================================
-- Verifying
-- ============================================================================
-- The job is registered:
--   select jobid, jobname, schedule, active from cron.job;
--
-- Recent runs (status should be 'succeeded' — this reflects the SQL call
-- itself, not the HTTP status):
--   select jobid, status, return_message, start_time
--   from cron.job_run_details
--   where jobid = (select jobid from cron.job where jobname = 'guardian-sweep')
--   order by start_time desc limit 10;
--
-- What the endpoint actually returned (this is the real check — expect 200):
--   select id, status_code, content, created
--   from net._http_response
--   order by created desc limit 10;
--
-- ============================================================================
-- Pausing / resuming
-- ============================================================================
-- Pause:
--   select cron.unschedule('guardian-sweep');
--
-- Resume: re-run STEP 3 above. The Vault secret persists through a pause, so
-- resuming is that one statement — you do not need to redo steps 1 or 2.
--
-- NOTE: do NOT try `update cron.job set active = false`. The cron.job table is
-- owned by a superuser role, so a direct UPDATE fails with
-- "permission denied for table job". cron.schedule/cron.unschedule are
-- security-definer functions and are the supported way to control jobs.
--
-- To change timing: re-run step 3 with a different cron expression.
-- ============================================================================
