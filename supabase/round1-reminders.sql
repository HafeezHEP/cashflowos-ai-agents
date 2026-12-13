-- Round 1: Reminders & appointment nudges — run every 5 minutes.
-- Paste into Supabase → SQL Editor → Run (once). Same pattern as the existing
-- 'hep-morning-brief' job: pg_cron calls the app's URL with the private trigger token
-- that lives only in public.app_secrets (name 'brief_trigger').
--
-- Needs the pg_cron and pg_net extensions (already on, because the morning brief uses them).
-- Safe to run again: the old job of the same name is removed first.

select cron.unschedule('hep-reminders')
where exists (select 1 from cron.job where jobname = 'hep-reminders');

select cron.schedule(
  'hep-reminders',
  '*/5 * * * *',
  $$
  select net.http_get(
    url := 'https://cashflowos-ai-agents-psi.vercel.app/api/cron-reminders',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select value from public.app_secrets where name = 'brief_trigger')
    )
  );
  $$
);

-- Check it:   select jobname, schedule, active from cron.job where jobname = 'hep-reminders';
-- Last runs:  select status, return_message, start_time from cron.job_run_details
--             where jobid = (select jobid from cron.job where jobname = 'hep-reminders')
--             order by start_time desc limit 5;
-- Stop it:    select cron.unschedule('hep-reminders');
