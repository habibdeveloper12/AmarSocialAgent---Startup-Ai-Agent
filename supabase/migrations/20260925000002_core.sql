-- Core schema. Every tenant table carries workspace_id and is protected by RLS (see 0003).
-- Row shapes mirror supabase/functions/_shared/core/types.ts.

set search_path = public, extensions;

create table agencies (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  white_label jsonb not null default '{}'
);

create table workspaces (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  agency_id uuid references agencies(id) on delete set null,
  name text not null,
  slug text not null unique,
  industry text not null default '',
  logo_url text,
  brand_colour text not null default '#F57722',
  timezone text not null default 'Australia/Sydney',
  currency text not null default 'AUD',
  business_hours jsonb not null default '{"days":[]}',
  is_agency_hq boolean not null default false
);

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  full_name text not null default '',
  email text not null default '',
  avatar_url text,
  title text,
  two_factor_enabled boolean not null default false
);

create table workspace_members (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','manager','agent','viewer')),
  status text not null default 'active' check (status in ('active','invited','suspended')),
  team_ids uuid[] not null default '{}',
  last_active_at timestamptz,
  unique (workspace_id, user_id)
);

create table teams (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  member_ids uuid[] not null default '{}',
  description text
);

create table channels (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  type text not null,
  name text not null,
  handle text not null default '',
  avatar_url text,
  external_id text not null default '',
  status text not null default 'connected' check (status in ('connected','expiring','error','disconnected')),
  token_expires_at timestamptz,
  error_message text,
  settings jsonb not null default '{}',
  followers int not null default 0,
  connected_at timestamptz,
  last_synced_at timestamptz
);

-- Encrypted channel access tokens. RLS enabled with NO policies: only the service role
-- (Edge Functions) can read or write. Tokens are encrypted with CHANNEL_TOKEN_KEY before insert.
create table channel_secrets (
  channel_id uuid primary key references channels(id) on delete cascade,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  access_token_encrypted text not null,
  refresh_token_encrypted text,
  updated_at timestamptz not null default now()
);

create table contacts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  email text,
  phone text,
  avatar_url text,
  company text,
  city text,
  lead_status text not null default 'new' check (lead_status in ('new','contacted','qualified','unqualified','customer','lost')),
  lead_score int not null default 0,
  deal_value numeric(12,2) not null default 0,
  tags text[] not null default '{}',
  owner_id uuid references auth.users(id) on delete set null,
  source text not null default '',
  custom jsonb not null default '{}',
  qualification jsonb not null default '[]',
  crm_sync jsonb not null default '{}',
  do_not_call boolean not null default false,
  consent_sms boolean not null default false,
  last_seen_at timestamptz,
  merged_into uuid references contacts(id) on delete set null
);

create table contact_identities (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  channel_type text not null,
  channel_id uuid references channels(id) on delete set null,
  external_id text not null,
  handle text not null default ''
);

create table conversations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  channel_id uuid not null references channels(id) on delete cascade,
  channel_type text not null,
  status text not null default 'open' check (status in ('open','snoozed','closed')),
  handled_by text not null default 'human' check (handled_by in ('bot','human')),
  needs_human boolean not null default false,
  assignee_id uuid references auth.users(id) on delete set null,
  ai_agent_id uuid,
  unread_count int not null default 0,
  last_message_at timestamptz not null default now(),
  last_message_preview text not null default '',
  last_inbound_at timestamptz,
  tags text[] not null default '{}',
  snoozed_until timestamptz,
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  subject text
);

create table messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  conversation_id uuid not null references conversations(id) on delete cascade,
  direction text not null check (direction in ('inbound','outbound')),
  sender_type text not null check (sender_type in ('contact','ai','human','system')),
  sender_id uuid,
  kind text not null default 'text' check (kind in ('text','image','video','audio','file','template','note')),
  body text not null default '',
  attachments jsonb not null default '[]',
  status text not null default 'sent' check (status in ('queued','sent','delivered','read','failed')),
  meta jsonb not null default '{}'
);

create table media_assets (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  type text not null check (type in ('image','video')),
  url text not null,
  thumbnail_url text,
  name text not null,
  width int not null default 0,
  height int not null default 0,
  size bigint not null default 0,
  alt_text text not null default '',
  duration int,
  folder text not null default 'General'
);

create table posts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  body text not null default '',
  post_type text not null default 'feed' check (post_type in ('feed','reel','story','carousel','thread','video')),
  status text not null default 'draft' check (status in ('draft','pending_approval','approved','scheduled','published','failed')),
  scheduled_at timestamptz,
  published_at timestamptz,
  media_ids uuid[] not null default '{}',
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  recurrence text not null default 'none' check (recurrence in ('none','daily','weekly','monthly')),
  first_comment text,
  tags text[] not null default '{}',
  error text,
  approval_note text
);

create table post_targets (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  post_id uuid not null references posts(id) on delete cascade,
  channel_id uuid not null references channels(id) on delete cascade,
  channel_type text not null,
  body_override text,
  status text not null default 'pending' check (status in ('pending','scheduled','publishing','published','failed')),
  external_id text,
  error text,
  attempts int not null default 0,
  published_at timestamptz,
  metrics jsonb not null default '{}'
);

create table comments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  channel_id uuid not null references channels(id) on delete cascade,
  channel_type text not null,
  post_id uuid references posts(id) on delete set null,
  post_title text not null default '',
  post_thumbnail text,
  contact_id uuid references contacts(id) on delete set null,
  parent_id uuid references comments(id) on delete cascade,
  author_name text not null,
  author_avatar text,
  is_own boolean not null default false,
  body text not null default '',
  sentiment text not null default 'neutral' check (sentiment in ('positive','neutral','negative','question','lead')),
  status text not null default 'unreplied' check (status in ('unreplied','replied','hidden','deleted')),
  liked boolean not null default false,
  ai_suggestion text,
  rule_id uuid
);

create table comment_rules (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  keywords text[] not null default '{}',
  channel_types text[] not null default '{}',
  action text not null check (action in ('auto_reply','auto_dm','tag','hide')),
  reply_text text,
  tag text,
  enabled boolean not null default true,
  match_count int not null default 0
);

create table ai_agents (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  avatar text not null default '🤖',
  personality text not null default '',
  tone int not null default 50,
  language text not null default 'English (Australia)',
  greeting text not null default '',
  instructions text not null default '',
  status text not null default 'draft' check (status in ('active','paused','draft')),
  channel_ids uuid[] not null default '{}',
  handoff jsonb not null default '{}',
  qualification jsonb not null default '{}',
  stats jsonb not null default '{}',
  last_trained_at timestamptz
);

create table ai_flows (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  agent_id uuid not null references ai_agents(id) on delete cascade,
  name text not null default 'Main flow',
  nodes jsonb not null default '[]',
  edges jsonb not null default '[]',
  updated_at timestamptz not null default now()
);

create table knowledge_items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  agent_id uuid not null references ai_agents(id) on delete cascade,
  type text not null check (type in ('faq','document','url','service','pricing','area','correction')),
  title text not null,
  content text not null default '',
  source_url text,
  status text not null default 'processing' check (status in ('ready','processing','failed')),
  embedding vector(1024),
  tokens int not null default 0
);

create table handoff_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  conversation_id uuid not null references conversations(id) on delete cascade,
  agent_id uuid references ai_agents(id) on delete set null,
  reason text not null,
  rule text not null,
  confidence real,
  resolved_at timestamptz
);

create table ai_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  agent_id uuid not null references ai_agents(id) on delete cascade,
  conversation_id uuid references conversations(id) on delete set null,
  question text not null,
  answer text not null,
  confidence real not null default 0,
  knowledge_ids uuid[] not null default '{}',
  rating text check (rating in ('up','down')),
  corrected boolean not null default false
);

create table voice_agents (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  voice_id text not null,
  language text not null default 'English',
  accent text not null default 'Australian',
  speed real not null default 1,
  personality text not null default '',
  greeting text not null default '',
  instructions text not null default '',
  knowledge_agent_id uuid references ai_agents(id) on delete set null,
  status text not null default 'draft' check (status in ('active','paused','draft')),
  use_cases jsonb not null default '{}'
);

create table voice_flows (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  voice_agent_id uuid not null references voice_agents(id) on delete cascade,
  nodes jsonb not null default '[]',
  edges jsonb not null default '[]',
  updated_at timestamptz not null default now()
);

create table phone_numbers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  number text not null,
  friendly_name text not null default '',
  country text not null default 'AU',
  type text not null default 'local' check (type in ('local','mobile','toll_free')),
  voice_agent_id uuid references voice_agents(id) on delete set null,
  routing text not null default 'ai' check (routing in ('ai','team','user')),
  route_target_id uuid,
  business_hours_only boolean not null default false,
  after_hours text not null default 'ai' check (after_hours in ('voicemail','ai','forward')),
  monthly_cost numeric(8,2) not null default 0,
  status text not null default 'active' check (status in ('active','pending')),
  capabilities jsonb not null default '{"voice":true,"sms":true}'
);

create table call_campaigns (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  voice_agent_id uuid not null references voice_agents(id) on delete cascade,
  status text not null default 'draft' check (status in ('draft','scheduled','running','paused','completed')),
  contact_ids uuid[] not null default '{}',
  schedule_start timestamptz,
  call_window jsonb not null default '{}',
  retry jsonb not null default '{}',
  consent_confirmed boolean not null default false,
  dnc_list text[] not null default '{}',
  stats jsonb not null default '{}',
  -- Outbound campaigns may only run once consent has been confirmed.
  constraint campaign_consent check (status in ('draft','completed') or consent_confirmed)
);

create table calls (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  contact_id uuid references contacts(id) on delete set null,
  voice_agent_id uuid references voice_agents(id) on delete set null,
  phone_number_id uuid references phone_numbers(id) on delete set null,
  campaign_id uuid references call_campaigns(id) on delete set null,
  direction text not null check (direction in ('inbound','outbound')),
  status text not null check (status in ('ringing','in_progress','completed','missed','voicemail','failed')),
  outcome text,
  handled_by text not null default 'ai' check (handled_by in ('ai','human')),
  agent_user_id uuid references auth.users(id) on delete set null,
  use_case text not null default 'inbound',
  from_number text not null,
  to_number text not null,
  started_at timestamptz not null default now(),
  duration_sec int not null default 0,
  cost numeric(8,2) not null default 0,
  recording_url text,
  transcript jsonb not null default '[]',
  summary text,
  sentiment text check (sentiment in ('positive','neutral','negative')),
  notes text
);

create table ad_accounts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  platform text not null check (platform in ('meta','google','tiktok','linkedin')),
  name text not null,
  external_id text not null,
  currency text not null default 'AUD',
  status text not null default 'connected' check (status in ('connected','error','disconnected')),
  connected_at timestamptz,
  cpl_target numeric(10,2) not null default 40
);

create table ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  ad_account_id uuid not null references ad_accounts(id) on delete cascade,
  platform text not null,
  name text not null,
  objective text not null,
  status text not null default 'draft' check (status in ('active','paused','ended','rejected','draft','in_review')),
  daily_budget numeric(10,2) not null default 0,
  start_date date not null default current_date,
  end_date date,
  audience jsonb not null default '{}'
);

create table ad_sets (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  campaign_id uuid not null references ad_campaigns(id) on delete cascade,
  name text not null,
  status text not null,
  daily_budget numeric(10,2) not null default 0,
  audience_summary text not null default '',
  totals jsonb not null default '{}'
);

create table ads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  campaign_id uuid not null references ad_campaigns(id) on delete cascade,
  ad_set_id uuid not null references ad_sets(id) on delete cascade,
  name text not null,
  status text not null,
  creative jsonb not null default '{}',
  rejection_reason text,
  totals jsonb not null default '{}'
);

create table ad_metrics_daily (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  campaign_id uuid not null references ad_campaigns(id) on delete cascade,
  date date not null,
  spend numeric(12,2) not null default 0,
  impressions int not null default 0,
  clicks int not null default 0,
  leads int not null default 0,
  revenue numeric(12,2) not null default 0,
  unique (campaign_id, date)
);

create table ad_alerts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  campaign_id uuid references ad_campaigns(id) on delete cascade,
  type text not null,
  severity text not null default 'warning',
  message text not null,
  resolved boolean not null default false
);

create table lead_forms (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  ad_account_id uuid not null references ad_accounts(id) on delete cascade,
  campaign_id uuid references ad_campaigns(id) on delete set null,
  platform text not null,
  name text not null,
  fields text[] not null default '{}',
  routing jsonb not null default '{}',
  leads_count int not null default 0
);

create table lead_submissions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  lead_form_id uuid not null references lead_forms(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  data jsonb not null default '{}',
  routed jsonb not null default '{}'
);

create table pipelines (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  stages jsonb not null default '[]'
);

create table deals (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  pipeline_id uuid not null references pipelines(id) on delete cascade,
  stage_id text not null,
  contact_id uuid not null references contacts(id) on delete cascade,
  title text not null,
  value numeric(12,2) not null default 0,
  owner_id uuid references auth.users(id) on delete set null,
  expected_close date,
  position int not null default 0
);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  contact_id uuid references contacts(id) on delete cascade,
  title text not null,
  due_at timestamptz,
  done boolean not null default false,
  assignee_id uuid references auth.users(id) on delete set null
);

create table notes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  body text not null,
  author_id uuid references auth.users(id) on delete set null
);

create table integrations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  provider text not null,
  status text not null default 'disconnected' check (status in ('connected','disconnected','error')),
  config jsonb not null default '{}',
  connected_at timestamptz,
  last_sync_at timestamptz,
  unique (workspace_id, provider)
);

create table webhooks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  url text not null,
  events text[] not null default '{}',
  secret text not null,
  enabled boolean not null default true,
  deliveries jsonb not null default '[]'
);

create table api_keys (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  prefix text not null,
  key_hash text not null,
  scopes text[] not null default '{}',
  last_used_at timestamptz,
  revoked boolean not null default false
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  type text not null,
  title text not null,
  body text not null default '',
  link text,
  read boolean not null default false
);

create table notification_prefs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  prefs jsonb not null default '{}',
  unique (workspace_id, user_id)
);

create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  actor_name text not null default '',
  action text not null,
  target text not null default '',
  meta jsonb not null default '{}',
  ip text
);

create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null unique references workspaces(id) on delete cascade,
  plan text not null check (plan in ('starter','growth','pro','agency')),
  status text not null default 'trialing',
  interval text not null default 'month',
  seats int not null default 1,
  current_period_end timestamptz not null,
  stripe_customer_id text
);

create table usage_records (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  metric text not null,
  period text not null,
  quantity numeric not null default 0,
  unique (workspace_id, metric, period)
);

create table invoices (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  number text not null,
  amount numeric(10,2) not null,
  currency text not null default 'AUD',
  status text not null default 'paid',
  issued_at timestamptz not null,
  period_label text not null default ''
);

create table saved_replies (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  title text not null,
  shortcut text not null default '',
  body text not null
);

create table tags (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  colour text not null default '#F57722',
  unique (workspace_id, name)
);

create table contact_properties (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  key text not null,
  label text not null,
  type text not null check (type in ('text','number','select','date','boolean')),
  options text[] not null default '{}',
  unique (workspace_id, key)
);

create table user_sessions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  device text not null,
  location text not null default '',
  ip text not null default '',
  last_active_at timestamptz not null default now(),
  current boolean not null default false
);

create table report_schedules (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  tab text not null,
  frequency text not null check (frequency in ('daily','weekly','monthly')),
  recipients text[] not null default '{}',
  next_run_at timestamptz not null,
  enabled boolean not null default true
);

create table channel_metrics_daily (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  channel_id uuid not null references channels(id) on delete cascade,
  date date not null,
  followers int not null default 0,
  reach int not null default 0,
  impressions int not null default 0,
  engagement int not null default 0,
  unique (channel_id, date)
);

-- Indexes for the hot paths (inbox list, thread pagination, calendars, dashboards).
create index on conversations (workspace_id, last_message_at desc);
create index on conversations (workspace_id, status, needs_human);
create index on messages (conversation_id, created_at desc);
create index on contacts (workspace_id, created_at desc);
create index on contact_identities (workspace_id, channel_type, external_id);
create index on posts (workspace_id, scheduled_at);
create index on posts (status, scheduled_at) where status = 'scheduled';
create index on post_targets (post_id);
create index on comments (workspace_id, created_at desc);
create index on comments (parent_id);
create index on calls (workspace_id, started_at desc);
create index on ad_metrics_daily (workspace_id, date);
create index on notifications (workspace_id, created_at desc);
create index on audit_logs (workspace_id, created_at desc);
create index on knowledge_items (agent_id);

-- Every workspace-scoped table also gets an index on workspace_id.
do $$
declare t text;
begin
  for t in select table_name from information_schema.columns
           where table_schema = 'public' and column_name = 'workspace_id'
  loop
    execute format('create index if not exists %I on public.%I (workspace_id)', t || '_workspace_idx', t);
  end loop;
end $$;

-- Profile row for every new auth user.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, ''), '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
