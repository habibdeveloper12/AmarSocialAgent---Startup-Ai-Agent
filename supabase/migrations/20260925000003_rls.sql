-- Row Level Security: users only see rows of workspaces they are active members of,
-- and writes are gated by role (owner > admin > manager > agent > viewer).
-- Mirrors the permissions matrix in src/lib/permissions.ts.

set search_path = public, extensions;

create function public.role_rank(r text) returns int
language sql immutable as $$
  select case r when 'owner' then 5 when 'admin' then 4 when 'manager' then 3 when 'agent' then 2 when 'viewer' then 1 else 0 end
$$;

create function public.is_member(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from workspace_members
    where workspace_id = ws and user_id = auth.uid() and status = 'active'
  )
$$;

create function public.has_role(ws uuid, min_role text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from workspace_members
    where workspace_id = ws and user_id = auth.uid() and status = 'active'
      and public.role_rank(role) >= public.role_rank(min_role)
  )
$$;

-- Minimum role required to write to each workspace table. Everyone who is a member can read.
do $$
declare
  rec record;
begin
  for rec in
    select * from (values
      -- day-to-day work: agents and above
      ('contacts', 'agent'), ('contact_identities', 'agent'), ('conversations', 'agent'), ('messages', 'agent'),
      ('comments', 'agent'), ('tasks', 'agent'), ('notes', 'agent'), ('deals', 'agent'), ('calls', 'agent'),
      ('posts', 'agent'), ('post_targets', 'agent'), ('media_assets', 'agent'), ('handoff_events', 'agent'),
      ('ai_logs', 'agent'), ('lead_submissions', 'agent'), ('ad_alerts', 'agent'),
      -- configuration: managers and above
      ('ai_agents', 'manager'), ('ai_flows', 'manager'), ('knowledge_items', 'manager'), ('voice_agents', 'manager'),
      ('voice_flows', 'manager'), ('call_campaigns', 'manager'), ('comment_rules', 'manager'), ('ad_campaigns', 'manager'),
      ('ad_sets', 'manager'), ('ads', 'manager'), ('lead_forms', 'manager'), ('pipelines', 'manager'),
      ('saved_replies', 'manager'), ('tags', 'manager'), ('report_schedules', 'manager'),
      -- workspace administration: admins and above
      ('channels', 'admin'), ('teams', 'admin'), ('phone_numbers', 'admin'), ('ad_accounts', 'admin'),
      ('integrations', 'admin'), ('webhooks', 'admin'), ('api_keys', 'admin'), ('contact_properties', 'admin'),
      ('workspace_members', 'admin'),
      -- written only by the service role (billing/usage/metrics/audit); members may read
      ('subscriptions', 'service'), ('usage_records', 'service'), ('invoices', 'service'),
      ('ad_metrics_daily', 'service'), ('channel_metrics_daily', 'service'), ('audit_logs', 'service'),
      ('user_sessions', 'service')
    ) as t(tbl, min_role)
  loop
    execute format('alter table public.%I enable row level security', rec.tbl);
    execute format('create policy "members read" on public.%I for select to authenticated using (public.is_member(workspace_id))', rec.tbl);
    if rec.min_role <> 'service' then
      execute format('create policy "write %s+" on public.%I for insert to authenticated with check (public.has_role(workspace_id, %L))', rec.min_role, rec.tbl, rec.min_role);
      execute format('create policy "update %s+" on public.%I for update to authenticated using (public.has_role(workspace_id, %L)) with check (public.has_role(workspace_id, %L))', rec.min_role, rec.tbl, rec.min_role, rec.min_role);
      execute format('create policy "delete %s+" on public.%I for delete to authenticated using (public.has_role(workspace_id, %L))', rec.min_role, rec.tbl, rec.min_role);
    end if;
  end loop;
end $$;

-- Owners cannot be removed or demoted by admins: only owners manage owner rows.
create function public.is_agency_owner_of(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from workspaces w join agencies a on a.id = w.agency_id where w.id = ws and a.owner_id = auth.uid())
$$;

create policy "only owners add owners" on workspace_members as restrictive for insert to authenticated
  with check (role <> 'owner' or public.has_role(workspace_id, 'owner') or public.is_agency_owner_of(workspace_id));
create policy "only owners change owners" on workspace_members as restrictive for update to authenticated
  using (role <> 'owner' or public.has_role(workspace_id, 'owner'))
  with check (role <> 'owner' or public.has_role(workspace_id, 'owner'));
create policy "only owners remove owners" on workspace_members as restrictive for delete to authenticated
  using (role <> 'owner' or public.has_role(workspace_id, 'owner'));

-- Audit log is readable by admins only (restrictive on top of "members read").
create policy "admins read audit" on audit_logs as restrictive for select to authenticated
  using (public.has_role(workspace_id, 'admin'));

-- Sessions: each user sees only their own.
create policy "own sessions" on user_sessions as restrictive for select to authenticated
  using (user_id = auth.uid());

-- Notifications: workspace-wide (user_id null) or addressed to me; I can mark mine read.
alter table notifications enable row level security;
create policy "read my notifications" on notifications for select to authenticated
  using (public.is_member(workspace_id) and (user_id is null or user_id = auth.uid()));
create policy "update my notifications" on notifications for update to authenticated
  using (public.is_member(workspace_id) and (user_id is null or user_id = auth.uid()));
create policy "agents create notifications" on notifications for insert to authenticated
  with check (public.has_role(workspace_id, 'agent'));

-- Notification preferences: my own row only.
alter table notification_prefs enable row level security;
create policy "own prefs" on notification_prefs for all to authenticated
  using (user_id = auth.uid() and public.is_member(workspace_id))
  with check (user_id = auth.uid() and public.is_member(workspace_id));

-- Channel secrets: RLS on, no policies → service role only.
alter table channel_secrets enable row level security;

-- Workspaces
alter table workspaces enable row level security;
create policy "members read workspace" on workspaces for select to authenticated using (public.is_member(id));
create policy "admins update workspace" on workspaces for update to authenticated using (public.has_role(id, 'admin')) with check (public.has_role(id, 'admin'));
create policy "agency owners create client workspaces" on workspaces for insert to authenticated
  with check (agency_id is not null and exists (select 1 from agencies a where a.id = agency_id and a.owner_id = auth.uid()));

-- Agencies
alter table agencies enable row level security;
create policy "agency visible to its members" on agencies for select to authenticated
  using (owner_id = auth.uid() or exists (select 1 from workspaces w where w.agency_id = agencies.id and public.is_member(w.id)));
create policy "agency owner updates" on agencies for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Profiles: my own, plus people who share a workspace with me.
alter table profiles enable row level security;
create policy "read shared profiles" on profiles for select to authenticated using (
  id = auth.uid() or exists (
    select 1 from workspace_members a join workspace_members b on a.workspace_id = b.workspace_id
    where a.user_id = auth.uid() and b.user_id = profiles.id
  )
);
create policy "update own profile" on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Agency owner bootstraps membership in a workspace they just created.
create policy "agency owner joins own client workspace" on workspace_members for insert to authenticated
  with check (user_id = auth.uid() and role = 'owner' and public.is_agency_owner_of(workspace_id));
