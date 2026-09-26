-- Scheduled jobs for a hosted Supabase project (already applied to production).
-- Run once per project in the SQL editor, after storing the service role key in Vault:
--   select vault.create_secret('<service_role key>', 'service_role_key');
-- Replace <project-ref> below. Not a migration: it points at one specific project URL.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.unschedule(jobname) from cron.job where jobname in ('publish-scheduled-posts', 'clean-ai-cache');

-- Publishes posts whose scheduled time has arrived, across all workspaces.
select cron.schedule('publish-scheduled-posts', '* * * * *', $$
  select net.http_post(
    url := 'https://<project-ref>.supabase.co/functions/v1/post-scheduler',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')),
    body := '{}'::jsonb, timeout_milliseconds := 20000)
$$);

-- Removes expired AI cache entries daily.
select cron.schedule('clean-ai-cache', '17 3 * * *', $$ delete from public.ai_cache where expires_at < now() $$);
