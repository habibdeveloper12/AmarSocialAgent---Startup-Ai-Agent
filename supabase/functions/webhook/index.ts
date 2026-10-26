// Channel webhook receiver: POST /functions/v1/webhook?channel=<type>
// Verifies the platform (Meta hub challenge / signature), normalises the payload, and ingests it
// with the service role. verify_jwt is disabled for this function in config.toml.

import { CHANNEL_TYPES, type ChannelType } from '../_shared/core/channels.ts'
import { ingestComment, ingestMessage } from '../_shared/core/handlers/inbound.ts'
import { normaliseWebhook, type NormalisedEvent } from '../_shared/core/handlers/normalise.ts'
import { getSenderProfile, graph } from '../_shared/meta.ts'
import { reportError } from '../_shared/monitoring.ts'
import { cors, json, makeContext, service } from '../_shared/serve.ts'

async function verifyMetaSignature(req: Request, raw: string): Promise<boolean> {
  const secret = Deno.env.get('META_APP_SECRET')
  if (!secret) return false
  const sig = req.headers.get('x-hub-signature-256')?.replace('sha256=', '')
  if (!sig) return false
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw))
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('')
  // Constant-time comparison
  if (hex.length !== sig.length) return false
  let diff = 0
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ sig.charCodeAt(i)
  return diff === 0
}

async function processEvents(channel: ChannelType, events: NormalisedEvent[]) {
  const ctx = makeContext(service)
  for (const ev of events) {
    // The same Page can be connected to more than one workspace (e.g. an agency and its client).
    const { data: channels } = await service.from('channels').select('*').eq('type', channel).eq('external_id', ev.account_external_id).neq('status', 'disconnected')
    for (const ch of channels ?? []) {
      try {
        if (ev.kind === 'message' && channel === 'whatsapp' && ev.attachments.some((a) => a.url.startsWith('wa-media:'))) {
          // WhatsApp media: look up the temporary download URL, fetch it with the token, store it in our bucket.
          const token = await ctx.getChannelToken(ch.id)
          for (const a of ev.attachments) {
            if (!a.url.startsWith('wa-media:')) continue
            try {
              const info = await graph(a.url.slice(9), { token })
              const file = await fetch(info.url, { headers: { authorization: `Bearer ${token}` } })
              const path = `${ch.workspace_id}/whatsapp/${crypto.randomUUID()}-${a.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-').slice(-50)}`
              await service.storage.from('media').upload(path, await file.arrayBuffer(), { contentType: info.mime_type })
              a.url = service.storage.from('media').getPublicUrl(path).data.publicUrl
            } catch {
              a.url = ''
            }
          }
          ev.attachments = ev.attachments.filter((a) => a.url)
        }
        if (ev.kind === 'message') {
          if ((channel === 'facebook' || channel === 'instagram') && /^(Facebook|Instagram) user$/.test(ev.sender_name)) {
            const token = await ctx.getChannelToken(ch.id)
            const profile = token !== 'mock-token' ? await getSenderProfile(channel, ev.sender_external_id, token) : null
            if (profile) Object.assign(ev, { sender_name: profile.name, sender_handle: profile.handle })
          }
          await ingestMessage(ctx, ch, ev)
        } else {
          await ingestComment(ctx, ch, ev)
        }
        await service.from('channels').update({ last_synced_at: new Date().toISOString() }).eq('id', ch.id)
      } catch (e) {
        console.error('webhook ingest', channel, e)
        reportError('webhook', e, { workspaceId: ch.workspace_id, channel })
      }
    }
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const url = new URL(req.url)
  const channel = url.searchParams.get('channel') as ChannelType | null
  if (!channel || !CHANNEL_TYPES.includes(channel)) return json({ error: 'Unknown channel' }, 400)

  // Meta subscription handshake
  if (req.method === 'GET' && url.searchParams.get('hub.mode') === 'subscribe') {
    const expected = Deno.env.get('META_VERIFY_TOKEN')
    const ok = !!expected && url.searchParams.get('hub.verify_token') === expected
    return new Response(ok ? url.searchParams.get('hub.challenge') : 'forbidden', { status: ok ? 200 : 403 })
  }

  const raw = await req.text()
  if (['facebook', 'instagram', 'whatsapp'].includes(channel) && !(await verifyMetaSignature(req, raw))) {
    return json({ error: 'Invalid signature' }, 401)
  }
  let payload: unknown
  try {
    payload = raw.startsWith('{') ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw))
  } catch {
    return json({ error: 'Invalid payload' }, 400)
  }
  const events = normaliseWebhook(channel, payload)

  // Reply to Meta at once (it retries slow webhooks); ingest + AI replies continue in the background.
  const work = processEvents(channel, events)
  ;(globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(work)
  return json({ received: events.length })
})
