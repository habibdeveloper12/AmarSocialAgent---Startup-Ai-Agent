// Channel webhook receiver: POST /functions/v1/webhook?channel=<type>
// Verifies the platform (Meta hub challenge / signature), normalises the payload, and ingests it
// with the service role. verify_jwt is disabled for this function in config.toml.

import { CHANNEL_TYPES, type ChannelType } from '../_shared/core/channels.ts'
import { ingestComment, ingestMessage } from '../_shared/core/handlers/inbound.ts'
import { normaliseWebhook } from '../_shared/core/handlers/normalise.ts'
import { cors, json, makeContext, service } from '../_shared/serve.ts'

async function verifyMetaSignature(req: Request, raw: string): Promise<boolean> {
  const secret = Deno.env.get('META_APP_SECRET')
  if (!secret) return (Deno.env.get('ADAPTER_MODE_CHANNELS') ?? Deno.env.get('ADAPTER_MODE') ?? 'mock') === 'mock'
  const sig = req.headers.get('x-hub-signature-256')?.replace('sha256=', '')
  if (!sig) return false
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw))
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return hex === sig
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const url = new URL(req.url)
  const channel = url.searchParams.get('channel') as ChannelType | null
  if (!channel || !CHANNEL_TYPES.includes(channel)) return json({ error: 'Unknown channel' }, 400)

  // Meta subscription handshake
  if (req.method === 'GET' && url.searchParams.get('hub.mode') === 'subscribe') {
    const ok = url.searchParams.get('hub.verify_token') === Deno.env.get('META_VERIFY_TOKEN')
    return new Response(ok ? url.searchParams.get('hub.challenge') : 'forbidden', { status: ok ? 200 : 403 })
  }

  const raw = await req.text()
  if (['facebook', 'instagram', 'whatsapp'].includes(channel) && !(await verifyMetaSignature(req, raw))) {
    return json({ error: 'Invalid signature' }, 401)
  }
  const payload = raw.startsWith('{') ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw))
  const events = normaliseWebhook(channel, payload)
  const ctx = makeContext(service)
  let processed = 0
  for (const ev of events) {
    const { data: ch } = await service.from('channels').select('*').eq('type', channel).eq('external_id', ev.account_external_id).maybeSingle()
    if (!ch) continue
    if (ev.kind === 'message') await ingestMessage(ctx, ch, ev)
    else await ingestComment(ctx, ch, ev)
    processed++
  }
  return json({ received: events.length, processed })
})
