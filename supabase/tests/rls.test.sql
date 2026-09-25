-- Row Level Security checks against the seeded data. Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- A user who only belongs to the solar workspace.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
values ('00000000-0000-0000-0000-000000000000', '99999999-0000-4000-a000-000000000001', 'authenticated', 'authenticated', 'outsider@example.com', '', now(), '{}', '{}', now(), now(), '', '', '', '');
insert into workspace_members (workspace_id, user_id, role) values ('10000000-0000-4000-a000-000000000002', '99999999-0000-4000-a000-000000000001', 'agent');

-- Helper to act as a user
create or replace function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

set local role authenticated;

-- Outsider: sees solar data, none of the dental workspace
select pg_temp.act_as('99999999-0000-4000-a000-000000000001');
select ok((select count(*) from conversations) > 0, 'outsider sees their own workspace conversations');
select is((select count(*) from conversations where workspace_id = '10000000-0000-4000-a000-000000000001')::int, 0, 'outsider cannot see another workspace''s conversations');
select is((select count(*) from contacts where workspace_id = '10000000-0000-4000-a000-000000000001')::int, 0, 'outsider cannot see another workspace''s contacts');
select is((select count(*) from channel_secrets)::int, 0, 'channel secrets are never readable by users');

-- Viewer (Emily) cannot write
select pg_temp.act_as('00000000-0000-4000-a000-000000000006');
select throws_ok(
  $$ insert into notes (workspace_id, contact_id, body) select workspace_id, id, 'x' from contacts where workspace_id = '10000000-0000-4000-a000-000000000001' limit 1 $$,
  '42501', null, 'viewer cannot create notes'
);

-- Agent (Jess) can reply but cannot change channels
select pg_temp.act_as('00000000-0000-4000-a000-000000000004');
select lives_ok(
  $$ insert into notes (workspace_id, contact_id, body) select workspace_id, id, 'Called back' from contacts where workspace_id = '10000000-0000-4000-a000-000000000001' limit 1 $$,
  'agent can create notes'
);
update channels set name = 'hijacked' where workspace_id = '10000000-0000-4000-a000-000000000001';
select is((select count(*) from channels where name = 'hijacked')::int, 0, 'agent cannot update channels (RLS filters the update)');

-- Billing is server-managed, even for owners
select pg_temp.act_as('00000000-0000-4000-a000-000000000001');
update subscriptions set plan = 'agency' where workspace_id = '10000000-0000-4000-a000-000000000001';
select is((select plan from subscriptions where workspace_id = '10000000-0000-4000-a000-000000000001'), 'pro', 'owners cannot change their subscription directly');

-- Audit log is admin-only
select pg_temp.act_as('00000000-0000-4000-a000-000000000004');
select is((select count(*) from audit_logs)::int, 0, 'agents cannot read the audit log');

select * from finish();
rollback;
