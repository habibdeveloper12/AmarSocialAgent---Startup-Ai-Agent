-- WordPress blog articles written in AmarSocialChat (usually by the AI writer) and published to a site.
create table public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  channel_id uuid not null references public.channels(id) on delete cascade,
  topic text not null default '',
  focus_keyword text not null default '',
  title text not null default '',
  slug text not null default '',
  meta_title text not null default '',
  meta_description text not null default '',
  excerpt text not null default '',
  content text not null default '',            -- HTML
  categories text[] not null default '{}',
  tags text[] not null default '{}',
  featured_image_url text,
  featured_image_alt text not null default '',
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'published', 'failed')),
  scheduled_at timestamptz,
  published_at timestamptz,
  wp_post_id bigint,
  url text,
  seo_score int not null default 0,
  error text,
  created_by uuid references auth.users(id) on delete set null
);
create index blog_posts_workspace_idx on public.blog_posts (workspace_id, created_at desc);

alter table public.blog_posts enable row level security;
create policy "members read" on public.blog_posts for select to authenticated using (public.is_member(workspace_id));
create policy "write agent+" on public.blog_posts for insert to authenticated with check (public.has_role(workspace_id, 'agent'));
create policy "update agent+" on public.blog_posts for update to authenticated using (public.has_role(workspace_id, 'agent')) with check (public.has_role(workspace_id, 'agent'));
create policy "delete agent+" on public.blog_posts for delete to authenticated using (public.has_role(workspace_id, 'agent'));

alter publication supabase_realtime add table public.blog_posts;
