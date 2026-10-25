// Sends an outbound message row to the contact through its channel and records the result.
// Shared by agent replies and AI agent replies (kept import-free of other handlers to avoid cycles).

import { f } from '../db.ts'
import type { Attachment, Conversation, Message } from '../types.ts'
import type { HandlerContext } from './context.ts'

/** Marks a channel as needing reconnection after the platform rejected its token. */
export async function flagReconnect(ctx: HandlerContext, channelId: string, error?: string) {
  await ctx.db.update('channels', channelId, { status: 'error', error_message: error ?? 'Access was revoked or expired. Reconnect this account.' })
}

export async function deliverMessage(
  ctx: HandlerContext,
  conv: Conversation,
  msg: Message,
  input: { body: string; attachments?: Attachment[]; template?: string | null; humanAgent?: boolean },
): Promise<Message> {
  const { db, adapters } = ctx
  const channel = await db.get('channels', conv.channel_id)
  const [identity] = await db.list('contact_identities', { filters: [f.eq('contact_id', conv.contact_id), f.eq('channel_type', conv.channel_type)], limit: 1 })
  let res: { ok: boolean; external_id?: string; error?: string; reconnect?: boolean }
  // Email: reply in the customer's thread (Re: subject + In-Reply-To/References of their last email).
  let email: { subject: string; inReplyTo: string | null; references: string[] } | undefined
  if (conv.channel_type === 'email') {
    const [lastIn] = await db.list('messages', { filters: [f.eq('conversation_id', conv.id), f.eq('direction', 'inbound')], order: [{ column: 'created_at', ascending: false }], limit: 1 })
    const subject = conv.subject?.trim() || 'Your enquiry'
    // A brand-new email (no inbound yet) keeps its own subject; replies get "Re:".
    email = { subject: !lastIn || /^re:/i.test(subject) ? subject : `Re: ${subject}`, inReplyTo: lastIn?.external_id ?? null, references: lastIn?.external_id ? [lastIn.external_id] : [] }
  }
  try {
    res = await adapters.channel(conv.channel_type).sendMessage({
      accountId: channel?.external_id ?? '',
      token: await ctx.getChannelToken(conv.channel_id),
      to: identity?.external_id ?? '',
      body: input.body,
      attachments: input.attachments,
      template: input.template ?? undefined,
      quickReplies: msg.meta.quick_replies,
      humanAgent: input.humanAgent,
      email,
    })
  } catch (e) {
    res = { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
  if (res.reconnect && channel) await flagReconnect(ctx, channel.id, res.error)
  return db.update('messages', msg.id, {
    status: res.ok ? 'sent' : 'failed',
    ...(res.external_id ? { external_id: res.external_id } : {}),
    ...(res.ok ? {} : { meta: { ...msg.meta, error: res.error ?? 'Could not send' } }),
  })
}
