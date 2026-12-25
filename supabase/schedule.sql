-- Runs the idle-reminders function every day. Replace PROJECT_REF before running. Safe to run again.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- The daily job proves itself to the function with a random secret that never leaves the database.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cron_secret');
  end if;
end $$;

create or replace function public.is_cron_secret(given text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'cron_secret' and decrypted_secret = given)
$$;
revoke all on function public.is_cron_secret(text) from public, anon, authenticated;
grant execute on function public.is_cron_secret(text) to service_role;

-- Every day at 16:00 UTC (10 or 11 AM Central).
select cron.schedule('idle-reminders', '0 16 * * *', $$
  select net.http_post(
    url := 'https://PROJECT_REF.supabase.co/functions/v1/idle-reminders',
    headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')))
$$);

-- Class games are kept for a day at most.
select cron.schedule('clear-class-games', '30 9 * * *', $$ delete from public.live_games where created_at < now() - interval '1 day' $$);
