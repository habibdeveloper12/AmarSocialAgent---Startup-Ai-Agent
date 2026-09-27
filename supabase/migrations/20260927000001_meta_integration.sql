-- Real Meta (Facebook / Instagram) integration.

-- Platform ids: needed to reply to / moderate comments and to ignore webhook retries (Meta redelivers).
alter table public.comments add column external_id text;
create unique index comments_channel_external_idx on public.comments (channel_id, external_id) where external_id is not null;

alter table public.messages add column external_id text;
create unique index messages_workspace_external_idx on public.messages (workspace_id, external_id) where external_id is not null;

-- Short-lived OAuth grant between "log in with Facebook" and "choose Pages to connect".
-- Holds the encrypted long-lived user token for up to 30 minutes. Service role only.
create table public.meta_oauth_grants (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  token_encrypted text not null,
  expires_at timestamptz not null default now() + interval '30 minutes'
);
alter table public.meta_oauth_grants enable row level security;
