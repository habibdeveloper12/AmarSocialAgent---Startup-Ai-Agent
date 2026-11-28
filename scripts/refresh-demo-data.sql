-- Keeps the demo agency ("Brightside Digital Agency") looking live on the hosted project.
-- The seed's timestamps are fixed at the moment it was generated, so after a few weeks every
-- "last 7 days" chart on the demo dashboards goes empty. This moves ALL timestamp/date columns of
-- the demo workspaces forward so the newest demo message is "now" again, keeping every gap intact.
--
-- Only rows whose workspace_id belongs to the demo agency are touched. Real workspaces never are.
--
-- Run once in the Supabase dashboard → SQL Editor (or via scripts/apply-migrations.mjs style API call).
-- It refreshes immediately and schedules a nightly refresh (03:30 Sydney) with pg_cron.

create or replace function public.refresh_demo_data(p_agency uuid default '20000000-0000-4000-a000-000000000001')
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  ws uuid[];
  anchor timestamptz;
  shift interval;
  days int;
  t record;
  fwd text;
  back text;
  rows_moved int := 0;
  n int;
begin
  select array_agg(id) into ws from workspaces where agency_id = p_agency;
  if ws is null then return 'no demo workspaces found'; end if;

  select max(created_at) into anchor from messages where workspace_id = any(ws);
  if anchor is null then return 'no demo messages found'; end if;

  shift := now() - anchor;
  days := current_date - anchor::date;
  if shift < interval '6 hours' then return 'demo data already current'; end if;

  for t in
    select c.table_name
    from information_schema.columns c
    join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name = 'workspace_id'
  loop
    -- Two phases (far future, then back) so unique keys on dates (e.g. one metrics row per day)
    -- never collide with rows that have not moved yet.
    select
      string_agg(format('%1$I = %1$I + %2$s', column_name,
        case when data_type = 'date' then (days + 365000)::text else quote_literal(shift + interval '365000 days') || '::interval' end), ', '),
      string_agg(format('%1$I = %1$I - %2$s', column_name,
        case when data_type = 'date' then '365000' else quote_literal(interval '365000 days') || '::interval' end), ', ')
    into fwd, back
    from information_schema.columns
    where table_schema = 'public' and table_name = t.table_name
      and is_generated = 'NEVER'
      and data_type in ('date', 'timestamp with time zone', 'timestamp without time zone');

    continue when fwd is null;
    execute format('update public.%I set %s where workspace_id = any($1)', t.table_name, fwd) using ws;
    get diagnostics n = row_count;
    execute format('update public.%I set %s where workspace_id = any($1)', t.table_name, back) using ws;
    rows_moved := rows_moved + n;
  end loop;

  return format('moved %s rows forward by %s', rows_moved, date_trunc('minute', shift));
end;
$$;

-- Only the database owner / cron may run it.
revoke all on function public.refresh_demo_data(uuid) from public, anon, authenticated;

-- Refresh right now.
select public.refresh_demo_data();

-- And every night at 03:30 Sydney time (17:30 UTC). Re-running this file replaces the job.
select cron.unschedule('refresh-demo-data') where exists (select 1 from cron.job where jobname = 'refresh-demo-data');
select cron.schedule('refresh-demo-data', '30 17 * * *', $$ select public.refresh_demo_data() $$);
