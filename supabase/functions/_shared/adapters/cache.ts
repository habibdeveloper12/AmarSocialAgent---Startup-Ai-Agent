// Response + embedding cache in front of the real AI adapters, to keep API spend low.
//   1. In-memory LRU per Edge Function worker (instant, lost on cold start)
//   2. Postgres `ai_cache` table (shared across workers, survives restarts; service role only)
// The key covers everything that changes the answer: provider/model, system prompt (which embeds
// the agent settings and the retrieved knowledge), the conversation and output mode. So editing the
// agent or its knowledge naturally misses the cache — no manual invalidation needed.
// Toggle with LLM_CACHE=on|off; TTLs via LLM_CACHE_TTL_HOURS and EMBED_CACHE_TTL_DAYS.

import { createClient } from 'npm:@supabase/supabase-js@2'
import type { EmbeddingAdapter, LlmAdapter } from '../core/adapters/types.ts'

const ENABLED = (Deno.env.get('LLM_CACHE') ?? 'on') !== 'off'
const LLM_TTL_MS = Number(Deno.env.get('LLM_CACHE_TTL_HOURS') ?? 24) * 3600_000
const EMBED_TTL_MS = Number(Deno.env.get('EMBED_CACHE_TTL_DAYS') ?? 90) * 86400_000
const MEMORY_MAX = 500

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const memory = new Map<string, { value: unknown; expires: number }>()

/** Runs cache bookkeeping after the response without letting the worker shut down first. */
function background(p: PromiseLike<unknown>) {
  const task = Promise.resolve(p).catch((e) => console.warn('ai_cache background task failed', e))
  ;(globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(task)
}

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Same question typed slightly differently ("What are your hours?" / "what are your hours") shares an entry. */
const normalise = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()

function remember(key: string, value: unknown, ttl: number) {
  if (memory.size >= MEMORY_MAX) memory.delete(memory.keys().next().value!) // oldest first
  memory.set(key, { value, expires: Date.now() + ttl })
}

async function lookup<T>(key: string): Promise<T | undefined> {
  const m = memory.get(key)
  if (m && m.expires > Date.now()) {
    memory.delete(key)
    memory.set(key, m) // refresh LRU position
    background(db.rpc('ai_cache_hit', { k: key }))
    return m.value as T
  }
  const { data } = await db.from('ai_cache').select('value, expires_at').eq('key', key).maybeSingle()
  if (data && new Date(data.expires_at).getTime() > Date.now()) {
    remember(key, data.value, new Date(data.expires_at).getTime() - Date.now())
    background(db.rpc('ai_cache_hit', { k: key }))
    return data.value as T
  }
  return undefined
}

function store(key: string, kind: 'llm' | 'embedding', model: string, value: unknown, ttl: number) {
  remember(key, value, ttl)
  // Fire-and-forget: a cache write must never slow down or fail the reply.
  background(db.from('ai_cache').upsert({ key, kind, model, value, expires_at: new Date(Date.now() + ttl).toISOString(), hits: 0 })
    .then(({ error }) => error && console.warn('ai_cache write failed', error.message)))
  if (Math.random() < 0.01) background(db.from('ai_cache').delete().lt('expires_at', new Date().toISOString()))
}

export function cachedLlm(inner: LlmAdapter, model: string): LlmAdapter {
  if (!ENABLED) return inner
  return {
    async complete(input) {
      const key = await sha256(JSON.stringify({
        k: 'llm', model, system: input.system, maxTokens: input.maxTokens ?? null, json: !!input.context,
        messages: input.messages.map((m) => [m.role, normalise(m.content)]),
      }))
      const hit = await lookup<{ text: string; confidence: number }>(key)
      if (hit) return hit
      const out = await inner.complete(input)
      store(key, 'llm', model, out, LLM_TTL_MS)
      return out
    },
  }
}

export function cachedEmbeddings(inner: EmbeddingAdapter, model: string): EmbeddingAdapter {
  if (!ENABLED) return inner
  const keyFor = (text: string, kind?: string) => sha256(JSON.stringify({ k: 'emb', model, kind: kind ?? null, text: kind === 'query' ? normalise(text) : text }))
  return {
    async embed(text, kind) {
      const key = await keyFor(text, kind)
      const hit = await lookup<number[]>(key)
      if (hit) return hit
      const out = await inner.embed(text, kind)
      store(key, 'embedding', model, out, EMBED_TTL_MS)
      return out
    },
    // Only texts that aren't cached go to the provider, in one batched request.
    async embedBatch(texts, kind) {
      const keys = await Promise.all(texts.map((t) => keyFor(t, kind)))
      const results: (number[] | undefined)[] = await Promise.all(keys.map((k) => lookup<number[]>(k)))
      const missing = results.flatMap((r, i) => (r ? [] : [i]))
      if (missing.length) {
        const fresh = inner.embedBatch
          ? await inner.embedBatch(missing.map((i) => texts[i]), kind)
          : await Promise.all(missing.map((i) => inner.embed(texts[i], kind)))
        missing.forEach((i, j) => {
          results[i] = fresh[j]
          store(keys[i], 'embedding', model, fresh[j], EMBED_TTL_MS)
        })
      }
      return results as number[][]
    },
  }
}
