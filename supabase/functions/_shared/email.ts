// Email over IMAP (receive) + SMTP (send). Deno only. Supabase Edge blocks port 587, so SMTP uses 465 (TLS).
// Credentials are stored encrypted in channel_secrets as JSON (see EmailSecret).

import { ImapFlow } from 'npm:imapflow@1'
import { simpleParser } from 'npm:mailparser@3'
import nodemailer from 'npm:nodemailer@6'

export interface EmailSecret {
  email: string
  fromName: string
  imap: { host: string; port: number; user: string; pass: string }
  smtp: { host: string; port: number; user: string; pass: string }
}

export interface FetchedEmail {
  uid: number
  messageId: string
  inReplyTo: string | null
  references: string[]
  subject: string
  fromEmail: string
  fromName: string
  text: string
  date: string
  attachments: { filename: string; contentType: string; content: Uint8Array }[]
}

const imapClient = (s: EmailSecret) =>
  new ImapFlow({ host: s.imap.host, port: s.imap.port, secure: true, auth: { user: s.imap.user, pass: s.imap.pass }, logger: false, socketTimeout: 30000 })

const smtpTransport = (s: EmailSecret) =>
  nodemailer.createTransport({ host: s.smtp.host, port: s.smtp.port, secure: true, auth: { user: s.smtp.user, pass: s.smtp.pass }, connectionTimeout: 20000 })

/** Turns provider errors into something a business owner can act on. */
export function friendlyMailError(e: unknown, part: 'IMAP' | 'SMTP'): string {
  const err = e as { authenticationFailed?: boolean; code?: string; message?: string }
  if (err.authenticationFailed || err.code === 'EAUTH') {
    return `${part === 'IMAP' ? 'Receiving' : 'Sending'}: the email or password was rejected. Gmail and Yahoo need an app password (not your normal password).`
  }
  if (err.code === 'ENOTFOUND' || err.code === 'ECONNREFUSED' || err.code === 'ETIMEDOUT' || err.code === 'ESOCKET') {
    return `${part === 'IMAP' ? 'Receiving' : 'Sending'}: couldn’t reach the mail server. Check the server name and port (IMAP 993, SMTP 465).`
  }
  return `${part}: ${err.message ?? String(e)}`
}

/** Logs in to both servers. Returns the inbox's current UID cursor so only newer mail is fetched later. */
export async function testEmail(s: EmailSecret): Promise<{ uidValidity: number; lastUid: number }> {
  const c = imapClient(s)
  let cursor: { uidValidity: number; lastUid: number }
  try {
    await c.connect()
    const box = await c.mailboxOpen('INBOX', { readOnly: true })
    cursor = { uidValidity: Number(box.uidValidity), lastUid: Math.max(0, Number(box.uidNext) - 1) }
  } catch (e) {
    throw new Error(friendlyMailError(e, 'IMAP'))
  } finally {
    await c.logout().catch(() => undefined)
  }
  try {
    await smtpTransport(s).verify()
  } catch (e) {
    throw new Error(friendlyMailError(e, 'SMTP'))
  }
  return cursor
}

const MAX_SIZE = 8e6 // skip anything larger (Edge CPU/memory limits); the customer still sees it in their mail app

/** Fetches messages newer than lastUid (at most `limit`). Resets the cursor if the mailbox was rebuilt. */
export async function fetchNewEmails(s: EmailSecret, cursor: { uidValidity: number; lastUid: number }, limit = 25) {
  const c = imapClient(s)
  const out: FetchedEmail[] = []
  let next = cursor
  await c.connect()
  try {
    const box = await c.mailboxOpen('INBOX', { readOnly: true })
    const uidValidity = Number(box.uidValidity)
    let from = cursor.lastUid + 1
    if (uidValidity !== cursor.uidValidity) from = Math.max(1, Number(box.uidNext) - limit)
    const uidNext = Number(box.uidNext)
    if (from >= uidNext) return { emails: out, cursor: { uidValidity, lastUid: uidNext - 1 } }
    let maxUid = from - 1
    for await (const m of c.fetch(`${from}:*`, { uid: true, size: true, source: true }, { uid: true })) {
      if (m.uid < from) continue
      maxUid = Math.max(maxUid, m.uid)
      if (out.length >= limit) continue
      if ((m.size ?? 0) > MAX_SIZE || !m.source) continue
      const p: any = await simpleParser(m.source)
      const from0 = p.from?.value?.[0] ?? {}
      out.push({
        uid: m.uid,
        messageId: p.messageId ?? `<uid-${uidValidity}-${m.uid}@${s.email}>`,
        inReplyTo: p.inReplyTo ?? null,
        references: Array.isArray(p.references) ? p.references : p.references ? [p.references] : [],
        subject: p.subject ?? '(no subject)',
        fromEmail: String(from0.address ?? '').toLowerCase(),
        fromName: from0.name || String(from0.address ?? 'Unknown sender'),
        text: stripQuoted(String(p.text ?? htmlToText(p.html ?? ''))),
        date: (p.date ?? new Date()).toISOString(),
        attachments: (p.attachments ?? []).filter((a: any) => a.size < 5e6 && a.contentDisposition !== 'inline').slice(0, 5)
          .map((a: any) => ({ filename: a.filename ?? 'attachment', contentType: a.contentType ?? 'application/octet-stream', content: new Uint8Array(a.content) })),
      })
    }
    next = { uidValidity, lastUid: Math.max(maxUid, from - 1) }
  } finally {
    await c.logout().catch(() => undefined)
  }
  return { emails: out, cursor: next }
}

function htmlToText(html: string) {
  return html.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, '').replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\n{3,}/g, '\n\n').trim()
}

/** Drops the quoted previous conversation ("On Mon, X wrote:" / "> …") so the inbox shows only the new reply. */
function stripQuoted(text: string) {
  const lines = text.split(/\r?\n/)
  const cut = lines.findIndex((l) => /^On .+wrote:\s*$/i.test(l.trim()) || /^-{2,}\s*Original Message\s*-{2,}/i.test(l.trim()) || /^From: .+/.test(l.trim()) && lines.some((x) => /^Sent: /.test(x.trim())))
  const kept = (cut > 0 ? lines.slice(0, cut) : lines).filter((l) => !l.startsWith('>'))
  return kept.join('\n').trim().slice(0, 20000)
}

/** Sends a reply (threaded via In-Reply-To/References) and files a copy in the Sent folder. */
export async function sendEmail(s: EmailSecret, input: { to: string; subject: string; text: string; inReplyTo?: string | null; references?: string[]; attachments?: { filename: string; href: string }[] }) {
  const info = await smtpTransport(s).sendMail({
    from: { name: s.fromName || s.email, address: s.email },
    to: input.to,
    subject: input.subject,
    text: input.text,
    inReplyTo: input.inReplyTo ?? undefined,
    references: input.references?.length ? input.references : undefined,
    attachments: input.attachments,
  })
  // Copy to Sent (best effort) so the reply also shows in Gmail/Outlook/webmail.
  try {
    const raw = await new Promise<Uint8Array>((resolve, reject) => {
      nodemailer.createTransport({ streamTransport: true, buffer: true }).sendMail({
        from: { name: s.fromName || s.email, address: s.email }, to: input.to, subject: input.subject, text: input.text,
        messageId: info.messageId, inReplyTo: input.inReplyTo ?? undefined, references: input.references, attachments: input.attachments,
      }, (err: Error | null, out: { message: Uint8Array }) => (err ? reject(err) : resolve(out.message)))
    })
    const c = imapClient(s)
    await c.connect()
    const sent = (await c.list()).find((b: any) => b.specialUse === '\\Sent')?.path ?? 'Sent'
    await c.append(sent, raw, ['\\Seen'])
    await c.logout()
  } catch { /* not critical */ }
  return info.messageId as string
}

/** Common providers: hosts and ports pre-filled in the connect form. */
export const EMAIL_PRESETS: Record<string, { imap: string; smtp: string; note?: string }> = {
  hostinger: { imap: 'imap.hostinger.com', smtp: 'smtp.hostinger.com' },
  gmail: { imap: 'imap.gmail.com', smtp: 'smtp.gmail.com', note: 'Needs an app password' },
  zoho: { imap: 'imap.zoho.com', smtp: 'smtp.zoho.com' },
  zoho_au: { imap: 'imap.zoho.com.au', smtp: 'smtp.zoho.com.au' },
  yahoo: { imap: 'imap.mail.yahoo.com', smtp: 'smtp.mail.yahoo.com', note: 'Needs an app password' },
  godaddy: { imap: 'imap.secureserver.net', smtp: 'smtpout.secureserver.net' },
}
