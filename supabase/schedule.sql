-- Runs the idle-reminders function every day at 16:00 UTC (10 or 11 AM Central).
-- Replace the two placeholders before running. Safe to run again: the same job name is updated.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('idle-reminders', '0 16 * * *', $$
  select net.http_post(url := 'https://PROJECT_REF.supabase.co/functions/v1/idle-reminders', headers := jsonb_build_object('x-cron-secret', 'CRON_SECRET'))
$$);

-- Class games are kept for a day at most.
select cron.schedule('clear-class-games', '30 9 * * *', $$ delete from public.live_games where created_at < now() - interval '1 day' $$);
