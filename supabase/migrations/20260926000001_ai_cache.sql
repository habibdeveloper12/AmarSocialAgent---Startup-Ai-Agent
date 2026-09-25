-- Server-side cache for LLM replies and embeddings, so repeated questions and unchanged knowledge
-- don't cost another API call. Written and read only by Edge Functions (service role): RLS is on
-- with no policies, so it is invisible to browser clients.

create table public.ai_cache (
  key text primary key,              -- sha256 of provider/model + normalised request
  kind text not null check (kind in ('llm', 'embedding')),
  model text not null,
  value jsonb not null,
  hits integer not null default 0,
  created_at timestamptz not null default now(),
  last_hit_at timestamptz,
  expires_at timestamptz not null
);

create index ai_cache_expires_idx on public.ai_cache (expires_at);

alter table public.ai_cache enable row level security;

-- Counts a cache hit (used for savings reporting) without a read-modify-write round trip.
create function public.ai_cache_hit(k text) returns void
language sql security definer set search_path = public as $$
  update ai_cache set hits = hits + 1, last_hit_at = now() where key = k;
$$;
revoke execute on function public.ai_cache_hit(text) from public, anon, authenticated;
grant execute on function public.ai_cache_hit(text) to service_role;
