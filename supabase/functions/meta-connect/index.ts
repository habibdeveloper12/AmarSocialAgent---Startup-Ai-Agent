// Real Facebook / Instagram connection (Facebook Login for Business).
//   step "accounts": { code, redirectUri, workspaceId } → exchanges the code, stores the user token briefly
//                    (encrypted) and returns the Pages + linked Instagram accounts to choose from.
//   step "connect":  { grantId, pageIds, instagramIds, workspaceId } → creates/updates channels, stores the
//                    Page tokens encrypted, and subscribes each Page to our webhooks.
// Page tokens never leave the server. Requires the admin role in the workspace.

import { createClient } from 'npm:@supabase/supabase-js@2'
import { decryptToken, encryptToken } from '../_shared/crypto.ts'
import { exchangeCode, graph, listPages, metaConfigured, setWelcome, subscribePage, type MetaPage } from '../_shared/meta.ts'
import { reportError } from '../_shared/monitoring.ts'
import { syncMetaChannel } from '../_shared/metaSync.ts'
import { cors, json, makeContext, service } from '../_shared/serve.ts'

const DEFAULT_SETTINGS = { signature: '', working_hours: 'workspace', ai_agent_id: null, auto_assign: true }

async function upsertChannel(workspaceId: string, type: 'facebook' | 'instagram', a: { external_id: string; name: string; handle: string; avatar_url: string | null; followers: number }, pageToken: string, metaUserId: string | null) {
  const now = new Date().toISOString()
  const patch = { name: a.name, handle: a.handle, avatar_url: a.avatar_url, followers: a.followers, status: 'connected', token_expires_at: null, error_message: null, connected_at: now, last_synced_at: now }
  const { data: existing } = await service.from('channels').select('id, settings').eq('workspace_id', workspaceId).eq('type', type).eq('external_id', a.external_id).maybeSingle()
  // The connecting Facebook user's app-scoped id lets the deauthorise/data-deletion callbacks find this channel.
  const settings = { ...(existing?.settings ?? DEFAULT_SETTINGS), ...(metaUserId ? { meta_user_id: metaUserId } : {}) }
  const { data: row, error } = existing
    ? await service.from('channels').update({ ...patch, settings }).eq('id', existing.id).select().single()
    : await service.from('channels').insert({ workspace_id: workspaceId, type, external_id: a.external_id, settings, ...patch }).select().single()
  if (error) throw error
  const { error: secretErr } = await service.from('channel_secrets').upsert({ channel_id: row.id, workspace_id: workspaceId, access_token_encrypted: await encryptToken(pageToken), updated_at: now })
  if (secretErr) throw secretErr
  await service.from('audit_logs').insert({ workspace_id: workspaceId, actor_id: null, actor_name: 'System', action: existing ? 'channel.reconnected' : 'channel.connected', target: `${type === 'facebook' ? 'Facebook' : 'Instagram'}: ${a.name}`, meta: {}, ip: null })
  return row
}

/** Imports recent history for the workspace's real Facebook/Instagram channels (optionally one channel). */
async function syncWorkspace(workspaceId: string, channelId?: string) {
  const ctx = makeContext(service)
  let q = service.from('channels').select('*').eq('workspace_id', workspaceId).in('type', ['facebook', 'instagram']).neq('status', 'disconnected')
  if (channelId) q = q.eq('id', channelId)
  const { data: channels } = await q
  const results = []
  for (const ch of channels ?? []) {
    const token = await ctx.getChannelToken(ch.id)
    if (token === 'mock-token') continue // seeded demo channel
    let subscribed = true
    if (ch.type === 'facebook') {
      // Re-assert the webhook subscription (idempotent) so new messages keep flowing.
      await subscribePage(ch.external_id, token).catch((e) => { subscribed = false; reportError('meta-subscribe', e, { workspaceId, channel: ch.name }) })
    }
    const r = { ...(await syncMetaChannel(ctx, ch, token)), subscribed }
    if (r.errors.length) reportError('meta-sync', new Error(r.errors.join('; ')), { workspaceId, channel: ch.name })
    results.push({ channel: ch.name, type: ch.type, ...r })
  }
  return results
}

/** Operator diagnostics: granted scopes (debug_token) and the Page's webhook subscription, per channel. */
async function diagnoseWorkspace(workspaceId: string) {
  const ctx = makeContext(service)
  const appToken = `${Deno.env.get('META_APP_ID')}|${Deno.env.get('META_APP_SECRET')}`
  const { data: channels } = await service.from('channels').select('*').eq('workspace_id', workspaceId).in('type', ['facebook', 'instagram'])
  const out = []
  for (const ch of channels ?? []) {
    const token = await ctx.getChannelToken(ch.id)
    if (token === 'mock-token') continue
    const r: Record<string, unknown> = { channel: ch.name, type: ch.type }
    try {
      const dbg: any = await graph('debug_token', { token: appToken, params: { input_token: token } })
      r.valid = dbg.data?.is_valid
      r.scopes = dbg.data?.scopes
      r.expires = dbg.data?.expires_at
    } catch (e) { r.debugError = e instanceof Error ? e.message : String(e) }
    if (ch.type === 'facebook') {
      try {
        const s: any = await graph(`${ch.external_id}/subscribed_apps`, { token })
        r.subscribed = (s.data ?? []).map((a: any) => ({ app: a.id, name: a.name, fields: a.subscribed_fields }))
      } catch (e) { r.subscribeError = e instanceof Error ? e.message : String(e) }
    }
    out.push(r)
  }
  return out
}

const background = (p: Promise<unknown>) =>
  (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(p.catch((e) => reportError('meta-sync', e)))

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    if (!metaConfigured()) return json({ error: 'Facebook connection isn’t set up on this server yet.' }, 400)
    const authHeader = req.headers.get('Authorization') ?? ''
    const token = authHeader.replace(/^Bearer\s+/i, '')

    // Scheduled / operator sync with the service role key.
    if (token === Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) {
      const body = await req.json().catch(() => ({}))
      if (body.step === 'diagnose' && body.workspaceId) return json({ results: await diagnoseWorkspace(body.workspaceId) })
      // Hourly cron: refresh insights and pick up anything a webhook missed, for every workspace with real Meta channels.
      if (body.step === 'sync-all') {
        const { data: rows } = await service.from('channel_secrets').select('workspace_id, channels!inner(type, status)').like('access_token_encrypted', 'v1:%').in('channels.type', ['facebook', 'instagram']).neq('channels.status', 'disconnected')
        const ids = [...new Set((rows ?? []).map((r: any) => r.workspace_id as string))]
        for (const id of ids) await syncWorkspace(id).catch((e) => reportError('meta-sync-all', e, { workspaceId: id }))
        return json({ workspaces: ids.length })
      }
      if (body.step !== 'sync' || !body.workspaceId) return json({ error: 'Only sync/diagnose are allowed with the service key' }, 400)
      return json({ results: await syncWorkspace(body.workspaceId, body.channelId) })
    }
    const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } })
    const { data: auth } = await userClient.auth.getUser(token)
    if (!auth?.user) return json({ error: 'Not signed in' }, 401)
    const body = await req.json().catch(() => ({}))
    if (!body.workspaceId) return json({ error: 'workspaceId is required' }, 400)
    const { data: isAdmin } = await userClient.rpc('has_role', { ws: body.workspaceId, min_role: 'admin' })
    if (!isAdmin) return json({ error: 'Only workspace admins can connect channels' }, 403)

    if (body.step === 'accounts') {
      if (!body.code || !body.redirectUri) return json({ error: 'Missing login code' }, 400)
      const userToken = await exchangeCode(body.code, body.redirectUri)
      const pages = await listPages(userToken)
      await service.from('meta_oauth_grants').delete().lt('expires_at', new Date().toISOString())
      const { data: grant, error } = await service.from('meta_oauth_grants')
        .insert({ workspace_id: body.workspaceId, user_id: auth.user.id, token_encrypted: await encryptToken(userToken) }).select('id').single()
      if (error) throw error
      return json({
        grantId: grant.id,
        pages: pages.map((p) => ({ id: p.id, name: p.name, picture: p.picture, followers: p.followers, instagram: p.instagram })),
      })
    }

    if (body.step === 'connect') {
      const { data: grant } = await service.from('meta_oauth_grants').select('*').eq('id', body.grantId).eq('user_id', auth.user.id).eq('workspace_id', body.workspaceId).maybeSingle()
      if (!grant || new Date(grant.expires_at).getTime() < Date.now()) return json({ error: 'This Facebook login has expired. Please connect again.' }, 400)
      const userToken = await decryptToken(grant.token_encrypted)
      const pages: MetaPage[] = await listPages(userToken)
      const metaUserId = ((await graph<any>('me', { token: userToken, params: { fields: 'id' } }).catch(() => null))?.id as string | undefined) ?? null
      const pageIds = new Set<string>(body.pageIds ?? [])
      const igIds = new Set<string>(body.instagramIds ?? [])
      const connected = []
      const warnings: string[] = []
      for (const p of pages) {
        const wantPage = pageIds.has(p.id)
        const wantIg = !!p.instagram && igIds.has(p.instagram.id)
        if (!wantPage && !wantIg) continue
        try {
          await subscribePage(p.id, p.access_token)
        } catch (e) {
          warnings.push(`${p.name}: couldn’t subscribe to new messages (${e instanceof Error ? e.message : e})`)
        }
        if (wantPage) connected.push(await upsertChannel(body.workspaceId, 'facebook', { external_id: p.id, name: p.name, handle: p.username ? `@${p.username}` : '', avatar_url: p.picture, followers: p.followers }, p.access_token, metaUserId))
        if (wantIg && p.instagram) connected.push(await upsertChannel(body.workspaceId, 'instagram', { external_id: p.instagram.id, name: p.instagram.name, handle: `@${p.instagram.username}`, avatar_url: p.instagram.picture, followers: p.instagram.followers }, p.access_token, metaUserId))
      }
      await service.from('meta_oauth_grants').delete().eq('id', grant.id)
      // Pull in recent conversations, posts and comments without making the user wait.
      background(syncWorkspace(body.workspaceId))
      return json({ connected, warnings })
    }

    // Messenger / Instagram welcome screen (greeting + ice-breaker questions).
    if (body.step === 'welcome') {
      const { data: ch } = await service.from('channels').select('*').eq('id', body.channelId).eq('workspace_id', body.workspaceId).maybeSingle()
      if (!ch || (ch.type !== 'facebook' && ch.type !== 'instagram')) return json({ error: 'Channel not found' }, 404)
      const pageToken = await makeContext(service).getChannelToken(ch.id)
      const greeting = String(body.greeting ?? '')
      const iceBreakers = (Array.isArray(body.iceBreakers) ? body.iceBreakers : []).map(String)
      if (pageToken !== 'mock-token') await setWelcome(pageToken, ch.type, greeting, iceBreakers)
      await service.from('channels').update({ settings: { ...ch.settings, welcome: { greeting, ice_breakers: iceBreakers } } }).eq('id', ch.id)
      return json({ ok: true })
    }

    if (body.step === 'sync') {
      return json({ results: await syncWorkspace(body.workspaceId, body.channelId) })
    }

    return json({ error: 'Unknown step' }, 400)
  } catch (e) {
    console.error('meta-connect', e)
    reportError('meta-connect', e)
    return json({ error: e instanceof Error ? e.message : String(e) }, 400)
  }
})
