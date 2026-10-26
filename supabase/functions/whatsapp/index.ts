// WhatsApp Cloud API connection (manual: Phone number ID + WhatsApp Business Account ID + access token).
//   step "connect"   { workspaceId, phoneNumberId, wabaId, token } (admin) → verifies, subscribes webhooks, saves channel + templates
//   step "templates" { workspaceId, channelId }                     (agent) → refreshes the approved template list
// Embedded Signup (one-click) replaces the manual fields once Meta grants Tech Provider access.

import { createClient } from 'npm:@supabase/supabase-js@2'
import { decryptToken, encryptToken } from '../_shared/crypto.ts'
import { GRAPH_VERSION } from '../_shared/meta.ts'
import { reportError } from '../_shared/monitoring.ts'
import { cors, json, service } from '../_shared/serve.ts'

const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`
const DEFAULT_SETTINGS = { signature: '', working_hours: 'workspace', ai_agent_id: null, auto_assign: true }

async function g(path: string, token: string, init: RequestInit = {}) {
  const res = await fetch(`${GRAPH}/${path}`, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(init.headers ?? {}) } })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error?.code === 190 ? 'The access token is invalid or expired. Generate a new one in Meta.' : `WhatsApp: ${j.error?.message ?? res.status}`)
  return j
}

async function templates(wabaId: string, token: string) {
  const r = await g(`${wabaId}/message_templates?fields=name,language,status,category,components&limit=100`, token)
  return (r.data ?? []).filter((t: any) => t.status === 'APPROVED').map((t: any) => ({
    name: t.name, language: t.language, category: t.category,
    body: (t.components ?? []).find((c: any) => c.type === 'BODY')?.text ?? '',
  }))
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const authHeader = req.headers.get('Authorization') ?? ''
    const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } })
    const { data: auth } = await userClient.auth.getUser(authHeader.replace(/^Bearer\s+/i, ''))
    if (!auth?.user) return json({ error: 'Not signed in' }, 401)
    const body = await req.json().catch(() => ({}))
    const { data: allowed } = await userClient.rpc('has_role', { ws: body.workspaceId, min_role: body.step === 'connect' ? 'admin' : 'agent' })
    if (!allowed) return json({ error: 'You don’t have permission to do this' }, 403)

    if (body.step === 'connect') {
      const phoneNumberId = String(body.phoneNumberId ?? '').trim()
      const wabaId = String(body.wabaId ?? '').trim()
      const token = String(body.token ?? '').trim()
      if (!/^\d+$/.test(phoneNumberId) || !/^\d+$/.test(wabaId) || !token) throw new Error('Enter the Phone number ID, WhatsApp Business Account ID and access token')
      const phone = await g(`${phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`, token)
      // Deliver this number's messages to our webhook (app-level subscription for the WABA).
      await g(`${wabaId}/subscribed_apps`, token, { method: 'POST' }).catch((e) => reportError('whatsapp-subscribe', e))
      const tpls = await templates(wabaId, token).catch(() => [])
      const now = new Date().toISOString()
      const { data: existing } = await service.from('channels').select('id, settings').eq('workspace_id', body.workspaceId).eq('type', 'whatsapp').eq('external_id', phoneNumberId).maybeSingle()
      const settings = { ...(existing?.settings ?? DEFAULT_SETTINGS), whatsapp: { waba_id: wabaId, templates: tpls, quality: phone.quality_rating ?? null } }
      const patch = { name: phone.verified_name || phone.display_phone_number, handle: phone.display_phone_number, status: 'connected', error_message: null, connected_at: now, last_synced_at: now, settings }
      const { data: row, error } = existing
        ? await service.from('channels').update(patch).eq('id', existing.id).select().single()
        : await service.from('channels').insert({ workspace_id: body.workspaceId, type: 'whatsapp', external_id: phoneNumberId, avatar_url: null, followers: 0, ...patch }).select().single()
      if (error) throw error
      await service.from('channel_secrets').upsert({ channel_id: row.id, workspace_id: body.workspaceId, access_token_encrypted: await encryptToken(token), updated_at: now })
      return json(row)
    }

    if (body.step === 'templates') {
      const { data: ch } = await service.from('channels').select('*').eq('id', body.channelId).eq('workspace_id', body.workspaceId).eq('type', 'whatsapp').single()
      const { data: sec } = await service.from('channel_secrets').select('access_token_encrypted').eq('channel_id', ch.id).single()
      const tpls = await templates(ch.settings.whatsapp.waba_id, await decryptToken(sec.access_token_encrypted))
      await service.from('channels').update({ settings: { ...ch.settings, whatsapp: { ...ch.settings.whatsapp, templates: tpls } } }).eq('id', ch.id)
      return json({ templates: tpls })
    }
    return json({ error: 'Unknown step' }, 400)
  } catch (e) {
    reportError('whatsapp', e)
    return json({ error: e instanceof Error ? e.message : String(e) }, 400)
  }
})
