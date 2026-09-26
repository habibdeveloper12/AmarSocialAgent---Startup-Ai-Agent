// Shared Edge Function entry: CORS, auth, workspace role checks, and a HandlerContext.
// User-invoked handlers run with the caller's JWT (RLS applies). Handlers that write
// service-only tables run with the service role, but only after an explicit role check.

import { createClient } from 'npm:@supabase/supabase-js@2'
import { createSupabaseDb } from './core/supabaseDb.ts'
import { HANDLERS } from './core/handlers/index.ts'
import type { HandlerContext } from './core/handlers/context.ts'
import { ALLOW_SIMULATE, createAdapters } from './adapters/registry.ts'
import { decryptToken } from './crypto.ts'
import { reportError } from './monitoring.ts'

const URL_ = Deno.env.get('SUPABASE_URL')!
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const AI_HANDLERS = new Set(['ai-reply', 'ai-write'])
const AI_DAILY_LIMIT = Number(Deno.env.get('AI_DAILY_LIMIT') ?? 300)

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } })

type Role = 'viewer' | 'agent' | 'manager' | 'admin' | 'owner'

interface HandlerConfig {
  /** 'user' = caller JWT + RLS; 'service' = service role after a role check on body.workspaceId */
  db: 'user' | 'service'
  minRole: Role
  /** Handler runs for any signed-in user without a workspace role check (e.g. onboarding). */
  noWorkspace?: boolean
}

const CONFIG: Record<string, HandlerConfig> = {
  simulate: { db: 'service', minRole: 'agent' },
  'ai-reply': { db: 'user', minRole: 'agent' },
  'ai-write': { db: 'user', minRole: 'agent' },
  'send-message': { db: 'user', minRole: 'agent' },
  'comment-action': { db: 'user', minRole: 'agent' },
  'publish-post': { db: 'user', minRole: 'agent' },
  'post-scheduler': { db: 'service', minRole: 'manager' },
  'ads-sync': { db: 'service', minRole: 'manager' },
  'ads-action': { db: 'user', minRole: 'manager' },
  'ads-create': { db: 'user', minRole: 'manager' },
  'ads-connect': { db: 'user', minRole: 'admin' },
  'oauth-connect': { db: 'service', minRole: 'admin' },
  voice: { db: 'user', minRole: 'agent' },
  knowledge: { db: 'user', minRole: 'manager' },
  billing: { db: 'user', minRole: 'owner' },
  'workspace-create': { db: 'service', minRole: 'owner' },
  // Any member may revoke their own session; the handler checks admin for invites and others' sessions.
  team: { db: 'service', minRole: 'viewer' },
  // Self-serve sign-up: the caller has no workspace yet, so there is no role to check (the handler limits one business per account).
  onboard: { db: 'service', minRole: 'viewer', noWorkspace: true },
}

async function inviteUser(email: string, fullName: string): Promise<string> {
  const redirectTo = Deno.env.get('APP_URL') ? `${Deno.env.get('APP_URL')}/login` : undefined
  const { data, error } = await service.auth.admin.inviteUserByEmail(email, { data: { full_name: fullName }, redirectTo })
  if (data?.user) return data.user.id
  // Already registered: reuse the existing account (its profile row is created by the auth trigger).
  const { data: profile } = await service.from('profiles').select('id').eq('email', email).maybeSingle()
  if (profile) return profile.id as string
  throw new Error(error?.message ?? 'Could not send the invitation')
}

const service = createClient(URL_, SERVICE, { auth: { persistSession: false } })

export function makeContext(client: ReturnType<typeof createClient>): HandlerContext {
  return {
    db: createSupabaseDb(client),
    adapters: createAdapters(),
    now: () => new Date(),
    async getChannelToken(channelId) {
      const { data } = await service.from('channel_secrets').select('access_token_encrypted').eq('channel_id', channelId).maybeSingle()
      return data ? decryptToken(data.access_token_encrypted) : 'mock-token'
    },
    inviteUser,
  }
}

export function serveHandler(name: string) {
  const handler = HANDLERS[name]
  const cfg = CONFIG[name]
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
    try {
      const authHeader = req.headers.get('Authorization') ?? ''
      const token = authHeader.replace(/^Bearer\s+/i, '')
      const body = await req.json().catch(() => ({}))

      // Demo simulations write fake conversations/calls; production backends reject them.
      if (!ALLOW_SIMULATE && (name === 'simulate' || (name === 'voice' && body.action === 'simulate-call'))) {
        return json({ error: 'Simulations are turned off on this workspace.' }, 403)
      }

      // Scheduled jobs (pg_cron / CI) call with the service role key.
      if (token === SERVICE) return json(await handler(makeContext(service), body, { userId: null }))

      const userClient = createClient(URL_, ANON, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } })
      const { data: auth } = await userClient.auth.getUser(token)
      if (!auth?.user) return json({ error: 'Not signed in' }, 401)

      if (!cfg.noWorkspace && (cfg.db === 'service' || body.workspaceId)) {
        if (!body.workspaceId) return json({ error: 'workspaceId is required' }, 400)
        const { data: ok } = await userClient.rpc('has_role', { ws: body.workspaceId, min_role: cfg.minRole })
        if (!ok) return json({ error: `This action needs the ${cfg.minRole} role or higher` }, 403)
      }
      // Cost cap: each workspace gets AI_DAILY_LIMIT model calls per day (cached answers still count, keeping this simple and strict).
      if (AI_HANDLERS.has(name) && body.workspaceId) {
        const { data: used, error } = await service.rpc('ai_usage_bump', { ws: body.workspaceId })
        if (!error && typeof used === 'number' && used > AI_DAILY_LIMIT) {
          return json({ error: `This workspace has reached today’s limit of ${AI_DAILY_LIMIT} AI requests. It resets at midnight (UTC).` }, 429)
        }
      }
      const ctx = makeContext(cfg.db === 'service' ? service : userClient)
      const result = await handler(ctx, body, { userId: auth.user.id })

      // OAuth connect: persist the (mock or real) access token encrypted, never returned to the client.
      if (name === 'oauth-connect' && body.step === 'connect' && result && (result as any).id) {
        const { encryptToken } = await import('./crypto.ts')
        const stored = Deno.env.get('CHANNEL_TOKEN_KEY') ? await encryptToken(body.accessToken ?? 'mock-token') : 'v0:mock'
        await service.from('channel_secrets').upsert({ channel_id: (result as any).id, workspace_id: body.workspaceId, access_token_encrypted: stored, updated_at: new Date().toISOString() })
      }
      return json(result ?? { ok: true })
    } catch (e) {
      console.error(name, e)
      reportError(name, e)
      return json({ error: e instanceof Error ? e.message : String(e) }, 400)
    }
  })
}

export { service }
