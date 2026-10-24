// Email channel (IMAP/SMTP).
//   step "test"    { workspaceId, account }  → logs in to IMAP + SMTP, reports problems in plain language.
//   step "connect" { workspaceId, account }  → tests, then saves the channel with encrypted credentials.
//   step "poll"    (service key / cron)      → fetches new mail for every email channel into the inbox.
// account = { email, fromName, password, imapHost, imapPort, smtpHost, smtpPort, username? }

import { createClient } from 'npm:@supabase/supabase-js@2'
import { decryptToken, encryptToken } from '../_shared/crypto.ts'
import { ingestMessage } from '../_shared/core/handlers/inbound.ts'
import { fetchNewEmails, testEmail, type EmailSecret } from '../_shared/email.ts'
import { reportError } from '../_shared/monitoring.ts'
import { cors, json, makeContext, service } from '../_shared/serve.ts'

const DEFAULT_SETTINGS = { signature: '', working_hours: 'workspace', ai_agent_id: null, auto_assign: true }

function toSecret(a: any): EmailSecret {
  const email = String(a.email ?? '').trim().toLowerCase()
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Enter a valid email address')
  if (!a.password) throw new Error('Enter the password (or app password)')
  const user = String(a.username || email).trim()
  return {
    email,
    fromName: String(a.fromName ?? '').trim(),
    imap: { host: String(a.imapHost).trim(), port: Number(a.imapPort) || 993, user, pass: String(a.password) },
    smtp: { host: String(a.smtpHost).trim(), port: Number(a.smtpPort) || 465, user, pass: String(a.password) },
  }
}

async function pollAll() {
  const ctx = makeContext(service)
  const { data: channels } = await service.from('channels').select('*').eq('type', 'email').neq('status', 'disconnected')
  let fetched = 0
  for (const ch of channels ?? []) {
    const { data: sec } = await service.from('channel_secrets').select('access_token_encrypted').eq('channel_id', ch.id).maybeSingle()
    if (!sec?.access_token_encrypted?.startsWith('v1:')) continue // seeded demo channel
    try {
      const secret = JSON.parse(await decryptToken(sec.access_token_encrypted)) as EmailSecret
      const cursor = ch.settings?.email_cursor ?? { uidValidity: 0, lastUid: 0 }
      const { emails, cursor: next } = await fetchNewEmails(secret, cursor)
      for (const m of emails) {
        if (!m.fromEmail || m.fromEmail === secret.email) continue // our own copies
        const attachments = []
        for (const a of m.attachments) {
          const path = `${ch.workspace_id}/email/${crypto.randomUUID()}-${a.filename.toLowerCase().replace(/[^a-z0-9.]+/g, '-').slice(-60)}`
          const { error } = await service.storage.from('media').upload(path, a.content, { contentType: a.contentType })
          if (!error) attachments.push({ type: a.contentType.startsWith('image/') ? 'image' as const : a.contentType.startsWith('video/') ? 'video' as const : a.contentType.startsWith('audio/') ? 'audio' as const : 'file' as const, url: service.storage.from('media').getPublicUrl(path).data.publicUrl, name: a.filename })
        }
        await ingestMessage(ctx, ch, {
          kind: 'message', channel_type: 'email', account_external_id: secret.email, message_external_id: m.messageId,
          sender_external_id: m.fromEmail, sender_name: m.fromName, sender_handle: m.fromEmail, sender_email: m.fromEmail,
          subject: m.subject, text: m.text || '(no text)', attachments, sent_at: m.date,
        })
        fetched++
      }
      await service.from('channels').update({ settings: { ...ch.settings, email_cursor: next }, last_synced_at: new Date().toISOString(), ...(ch.status === 'error' ? { status: 'connected', error_message: null } : {}) }).eq('id', ch.id)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (/rejected|password/i.test(msg) || (e as any).authenticationFailed) {
        await service.from('channels').update({ status: 'error', error_message: 'The mailbox password was rejected. Reconnect this inbox.' }).eq('id', ch.id)
      }
      reportError('email-poll', e, { workspaceId: ch.workspace_id, channel: ch.name })
    }
  }
  return { mailboxes: channels?.length ?? 0, fetched }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const authHeader = req.headers.get('Authorization') ?? ''
    const token = authHeader.replace(/^Bearer\s+/i, '')
    const body = await req.json().catch(() => ({}))

    if (token === Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) {
      if (body.step === 'poll') return json(await pollAll())
      return json({ error: 'Only poll is allowed with the service key' }, 400)
    }

    const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } })
    const { data: auth } = await userClient.auth.getUser(token)
    if (!auth?.user) return json({ error: 'Not signed in' }, 401)
    if (!body.workspaceId) return json({ error: 'workspaceId is required' }, 400)
    const { data: isAdmin } = await userClient.rpc('has_role', { ws: body.workspaceId, min_role: 'admin' })
    if (!isAdmin) return json({ error: 'Only workspace admins can connect inboxes' }, 403)

    const secret = toSecret(body.account ?? {})
    const cursor = await testEmail(secret)
    if (body.step === 'test') return json({ ok: true })

    if (body.step === 'connect') {
      const now = new Date().toISOString()
      const { data: existing } = await service.from('channels').select('id, settings').eq('workspace_id', body.workspaceId).eq('type', 'email').eq('external_id', secret.email).maybeSingle()
      // Start from "now": only mail that arrives after connecting lands in the inbox.
      const settings = { ...(existing?.settings ?? DEFAULT_SETTINGS), email_cursor: cursor, email: { imap_host: secret.imap.host, smtp_host: secret.smtp.host } }
      const patch = { name: secret.fromName || secret.email, handle: secret.email, status: 'connected', error_message: null, connected_at: now, last_synced_at: now, settings }
      const { data: row, error } = existing
        ? await service.from('channels').update(patch).eq('id', existing.id).select().single()
        : await service.from('channels').insert({ workspace_id: body.workspaceId, type: 'email', external_id: secret.email, avatar_url: null, followers: 0, ...patch }).select().single()
      if (error) throw error
      await service.from('channel_secrets').upsert({ channel_id: row.id, workspace_id: body.workspaceId, access_token_encrypted: await encryptToken(JSON.stringify(secret)), updated_at: now })
      await service.from('audit_logs').insert({ workspace_id: body.workspaceId, actor_id: auth.user.id, actor_name: auth.user.email ?? 'User', action: existing ? 'channel.reconnected' : 'channel.connected', target: `Email: ${secret.email}`, meta: {}, ip: null })
      return json(row)
    }
    return json({ error: 'Unknown step' }, 400)
  } catch (e) {
    reportError('email', e)
    return json({ error: e instanceof Error ? e.message : String(e) }, 400)
  }
})
