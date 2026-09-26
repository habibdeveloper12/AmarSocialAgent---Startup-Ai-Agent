-- Security hardening (Supabase security advisor) + per-workspace daily AI usage cap.

-- The app uses PostgREST only; GraphQL would expose every table's shape to anyone with the anon key.
drop extension if exists pg_graphql;

-- Security-definer helpers: never callable by signed-out visitors.
do $$
declare fn regprocedure;
begin
  for fn in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('has_role', 'is_member', 'is_agency_owner_of')
  loop
    execute format('revoke execute on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated, service_role', fn);
  end loop;
  for fn in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'handle_new_user'
  loop
    -- Trigger function: runs from the auth.users trigger only.
    execute format('revoke execute on function %s from public, anon, authenticated', fn);
  end loop;
  for fn in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'role_rank'
  loop
    execute format('alter function %s set search_path = public', fn);
  end loop;
end $$;

-- ── Daily AI calls per workspace (cost cap) ──────────────────────────────
create table public.ai_usage_daily (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  day date not null default current_date,
  calls integer not null default 0,
  primary key (workspace_id, day)
);
alter table public.ai_usage_daily enable row level security;
create policy "members read their AI usage" on public.ai_usage_daily for select to authenticated
  using (public.is_member(workspace_id));

-- Atomically counts one AI call and returns today's total. Service role only.
create function public.ai_usage_bump(ws uuid) returns integer
language sql security definer set search_path = public as $$
  insert into ai_usage_daily (workspace_id, day, calls) values (ws, current_date, 1)
  on conflict (workspace_id, day) do update set calls = ai_usage_daily.calls + 1
  returning calls;
$$;
revoke execute on function public.ai_usage_bump(uuid) from public, anon, authenticated;
grant execute on function public.ai_usage_bump(uuid) to service_role;
