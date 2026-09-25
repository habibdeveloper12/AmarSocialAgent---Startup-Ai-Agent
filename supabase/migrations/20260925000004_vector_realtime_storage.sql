set search_path = public, extensions;

-- ── Knowledge base vector search ───────────────────────────────────────────
create index knowledge_items_embedding_idx on knowledge_items using hnsw (embedding vector_cosine_ops);

-- security invoker: RLS on knowledge_items still applies to the caller.
create function public.match_knowledge(p_agent_id uuid, p_embedding vector(1024), p_k int default 4)
returns table (
  id uuid, created_at timestamptz, workspace_id uuid, agent_id uuid, type text, title text, content text,
  source_url text, status text, tokens int, similarity double precision
)
language sql stable security invoker set search_path = public, extensions as $$
  select k.id, k.created_at, k.workspace_id, k.agent_id, k.type, k.title, k.content, k.source_url, k.status, k.tokens,
         1 - (k.embedding <=> p_embedding) as similarity
  from knowledge_items k
  where k.agent_id = p_agent_id and k.embedding is not null and k.status = 'ready'
  order by k.embedding <=> p_embedding
  limit p_k
$$;

-- ── Realtime ───────────────────────────────────────────────────────────────
alter publication supabase_realtime add table
  messages, conversations, comments, calls, notifications, posts, post_targets, handoff_events, lead_submissions, ad_alerts;

-- ── Storage: media library bucket, one folder per workspace ────────────────
insert into storage.buckets (id, name, public) values ('media', 'media', true)
on conflict (id) do nothing;

create policy "workspace members upload media" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.has_role(((storage.foldername(name))[1])::uuid, 'agent'));
create policy "workspace members read media" on storage.objects for select to authenticated
  using (bucket_id = 'media' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy "workspace members delete media" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.has_role(((storage.foldername(name))[1])::uuid, 'agent'));
