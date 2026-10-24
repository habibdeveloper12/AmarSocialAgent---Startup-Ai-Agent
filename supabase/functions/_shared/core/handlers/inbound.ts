// Persists normalised inbound events: contact resolution, conversation threading,
// comment rules and AI auto-reply.

import { channelSupports, unsupportedReason } from '../channels.ts'
import { avatarColour } from '../content.ts'
import { f, nowIso } from '../db.ts'
import { classifySentiment } from '../sentiment.ts'
import type { Channel, Comment, Contact, Conversation } from '../types.ts'
import { aiWrite, generateAiReply } from './ai.ts'
import type { HandlerContext } from './context.ts'
import type { NormalisedComment, NormalisedMessage } from './normalise.ts'

export async function resolveContact(
  ctx: HandlerContext,
  channel: Channel,
  who: { external_id: string; name: string; handle: string; phone?: string | null; email?: string | null; source?: string },
): Promise<Contact> {
  const { db } = ctx
  // Facebook returns a relay placeholder (<id>@facebook.com) instead of a real address: never store or match on it.
  if (who.email && /@facebook\.com$/i.test(who.email)) who = { ...who, email: null }
  const [identity] = await db.list('contact_identities', {
    filters: [f.eq('workspace_id', channel.workspace_id), f.eq('channel_type', channel.type), f.eq('external_id', who.external_id)],
    limit: 1,
  })
  if (identity) {
    const c = await db.get('contacts', identity.contact_id)
    if (c) return c
  }
  // Match on email/phone before creating a duplicate.
  if (who.email || who.phone) {
    const existing = await db.list('contacts', {
      filters: [f.eq('workspace_id', channel.workspace_id), who.email ? f.eq('email', who.email) : f.eq('phone', who.phone)],
      limit: 1,
    })
    if (existing[0]) {
      await db.insert('contact_identities', { workspace_id: channel.workspace_id, contact_id: existing[0].id, channel_type: channel.type, channel_id: channel.id, external_id: who.external_id, handle: who.handle })
      return existing[0]
    }
  }
  const [contact] = await db.insert('contacts', {
    workspace_id: channel.workspace_id,
    name: who.name,
    email: who.email ?? null,
    phone: who.phone ?? null,
    avatar_url: null,
    company: null,
    city: null,
    lead_status: 'new',
    lead_score: 10,
    deal_value: 0,
    tags: [],
    owner_id: null,
    source: who.source ?? channel.type,
    custom: { avatar_colour: avatarColour(who.name) },
    qualification: [],
    crm_sync: { provider: 'hubspot', status: 'pending', synced_at: null, external_id: null },
    do_not_call: false,
    consent_sms: false,
    last_seen_at: nowIso(),
    merged_into: null,
  })
  await db.insert('contact_identities', { workspace_id: channel.workspace_id, contact_id: contact.id, channel_type: channel.type, channel_id: channel.id, external_id: who.external_id, handle: who.handle })
  return contact
}

export async function ingestMessage(ctx: HandlerContext, channel: Channel, msg: NormalisedMessage): Promise<{ conversation: Conversation; contact: Contact } | null> {
  const { db } = ctx
  // Meta redelivers webhooks it thinks failed: ignore a message we already stored.
  if (msg.message_external_id) {
    const [dup] = await db.list('messages', { filters: [f.eq('workspace_id', channel.workspace_id), f.eq('external_id', msg.message_external_id)], limit: 1 })
    if (dup) return null
  }
  const contact = await resolveContact(ctx, channel, {
    external_id: msg.sender_external_id,
    name: msg.sender_name,
    handle: msg.sender_handle,
    phone: msg.sender_phone,
    email: msg.sender_email,
  })
  const [open] = await db.list('conversations', {
    filters: [f.eq('workspace_id', channel.workspace_id), f.eq('contact_id', contact.id), f.eq('channel_id', channel.id), f.neq('status', 'closed')],
    order: [{ column: 'last_message_at', ascending: false }],
    limit: 1,
  })
  const agentId = channel.settings.ai_agent_id
  const agent = agentId ? await db.get('ai_agents', agentId) : null
  const botActive = agent?.status === 'active'
  const preview = msg.text || (msg.attachments[0] ? `📎 ${msg.attachments[0].name}` : '')

  let conversation: Conversation
  if (open) {
    conversation = await db.update('conversations', open.id, {
      status: 'open',
      snoozed_until: null,
      unread_count: open.unread_count + 1,
      last_message_at: msg.sent_at,
      last_message_preview: preview.slice(0, 140),
      last_inbound_at: msg.sent_at,
    })
  } else {
    ;[conversation] = await db.insert('conversations', {
      workspace_id: channel.workspace_id,
      contact_id: contact.id,
      channel_id: channel.id,
      channel_type: channel.type,
      status: 'open',
      handled_by: botActive ? 'bot' : 'human',
      needs_human: !botActive,
      assignee_id: null,
      ai_agent_id: botActive ? agent!.id : null,
      unread_count: 1,
      last_message_at: msg.sent_at,
      last_message_preview: preview.slice(0, 140),
      last_inbound_at: msg.sent_at,
      tags: [],
      snoozed_until: null,
      priority: 'normal',
      subject: msg.subject ?? null,
    })
  }
  await db.insert('messages', {
    workspace_id: channel.workspace_id,
    conversation_id: conversation.id,
    direction: 'inbound',
    sender_type: 'contact',
    sender_id: contact.id,
    kind: msg.attachments[0]?.type === 'audio' ? 'audio' : msg.attachments[0]?.type === 'image' ? 'image' : msg.attachments[0]?.type === 'video' ? 'video' : 'text',
    body: msg.text,
    attachments: msg.attachments,
    status: 'delivered',
    meta: {},
    external_id: msg.message_external_id ?? null,
    created_at: msg.sent_at,
  })
  await db.update('contacts', contact.id, { last_seen_at: msg.sent_at })
  await db.insert('notifications', {
    workspace_id: channel.workspace_id,
    user_id: null,
    type: 'message',
    title: `New message from ${contact.name}`,
    body: preview.slice(0, 120),
    link: `/inbox/${conversation.id}`,
    read: false,
  })

  if (conversation.handled_by === 'bot' && conversation.ai_agent_id && msg.text) {
    await generateAiReply(ctx, { workspaceId: channel.workspace_id, agentId: conversation.ai_agent_id, message: msg.text, conversationId: conversation.id })
    conversation = (await db.get('conversations', conversation.id)) ?? conversation
  }
  return { conversation, contact }
}

export async function ingestComment(ctx: HandlerContext, channel: Channel, c: NormalisedComment) {
  const { db } = ctx
  const [dup] = await db.list('comments', { filters: [f.eq('channel_id', channel.id), f.eq('external_id', c.comment_external_id)], limit: 1 })
  if (dup) return dup
  // Replies to a comment we already have are threaded under it.
  const [parent] = c.parent_external_id ? await db.list('comments', { filters: [f.eq('channel_id', channel.id), f.eq('external_id', c.parent_external_id)], limit: 1 }) : []
  const sentiment = classifySentiment(c.text)
  const suggestion = (await aiWrite(ctx, { mode: 'suggest reply', text: c.text })).text
  const [comment] = await db.insert('comments', {
    workspace_id: channel.workspace_id,
    channel_id: channel.id,
    channel_type: channel.type,
    post_id: null,
    post_title: c.post_title,
    post_thumbnail: null,
    contact_id: null,
    parent_id: parent?.id ?? null,
    author_name: c.author_name,
    author_avatar: null,
    is_own: false,
    body: c.text,
    sentiment,
    status: 'unreplied',
    liked: false,
    ai_suggestion: suggestion,
    rule_id: null,
    external_id: c.comment_external_id,
    created_at: c.sent_at,
  })

  // Auto-rules: first matching enabled rule wins.
  const rules = await db.list('comment_rules', { filters: [f.eq('workspace_id', channel.workspace_id), f.eq('enabled', true)] })
  const text = c.text.toLowerCase()
  const rule = rules.find((r) => (r.channel_types.length === 0 || r.channel_types.includes(channel.type)) && r.keywords.some((k) => text.includes(k.toLowerCase())))
  if (rule) {
    await db.update('comment_rules', rule.id, { match_count: rule.match_count + 1 })
    const platform = ctx.adapters.channel(channel.type)
    const token = () => ctx.getChannelToken(channel.id)
    if (rule.action === 'hide') {
      await platform.moderateComment({ accountId: channel.external_id, token: await token(), commentId: c.comment_external_id, action: 'hide' }).catch(() => undefined)
      await db.update('comments', comment.id, { status: 'hidden', rule_id: rule.id })
    } else if (rule.action === 'tag') {
      await db.update('comments', comment.id, { rule_id: rule.id, sentiment: rule.tag === 'lead' ? 'lead' : comment.sentiment })
    } else if (rule.action === 'auto_reply' && rule.reply_text && channelSupports(channel.type, 'can_reply_comments')) {
      const res = await platform.replyToComment({ accountId: channel.external_id, token: await token(), commentId: c.comment_external_id, body: rule.reply_text })
      if (res.ok) {
        await db.insert('comments', ownReply(comment, channel.name, rule.reply_text, rule.id))
        await db.update('comments', comment.id, { status: 'replied', rule_id: rule.id })
      }
    } else if (rule.action === 'auto_dm' && rule.reply_text && channelSupports(channel.type, 'can_send_dms')) {
      await replyPrivately(ctx, comment.id, rule.reply_text)
      await db.update('comments', comment.id, { rule_id: rule.id })
    }
  }
  return (await db.get('comments', comment.id))!
}

/** Builds our own reply row threaded under a comment. */
export function ownReply(parent: Comment, authorName: string, body: string, ruleId: string | null = null): Partial<Comment> {
  return {
    workspace_id: parent.workspace_id,
    channel_id: parent.channel_id,
    channel_type: parent.channel_type,
    post_id: parent.post_id,
    post_title: parent.post_title,
    post_thumbnail: parent.post_thumbnail,
    contact_id: null,
    parent_id: parent.id,
    author_name: authorName,
    author_avatar: null,
    is_own: true,
    body,
    sentiment: 'neutral',
    status: 'replied',
    liked: false,
    ai_suggestion: null,
    rule_id: ruleId,
    created_at: nowIso(),
  }
}

/** “Reply privately by DM”: opens (or reuses) a conversation with the commenter. */
export async function replyPrivately(ctx: HandlerContext, commentId: string, text: string) {
  const { db } = ctx
  const comment = await db.get('comments', commentId)
  if (!comment) throw new Error('Comment not found')
  const channel = await db.get('channels', comment.channel_id)
  if (!channel) throw new Error('Channel not found')
  if (!channel.settings) throw new Error('Channel misconfigured')
  if (!channelSupports(channel.type, 'can_send_dms')) throw new Error(unsupportedReason(channel.type, 'can_send_dms'))
  // Real platforms (Meta Private Replies): the DM goes to the commenter and returns their messaging id.
  const adapter = ctx.adapters.channel(channel.type)
  let recipientId: string | undefined
  if (adapter.privateReply && comment.external_id) {
    const res = await adapter.privateReply({ accountId: channel.external_id, token: await ctx.getChannelToken(channel.id), commentId: comment.external_id, body: text })
    if (!res.ok) throw new Error(res.error ?? 'Private reply failed')
    recipientId = res.recipientId
  }
  const contact = await resolveContact(ctx, channel, { external_id: recipientId ?? `commenter:${comment.author_name}`, name: comment.author_name, handle: comment.author_name, source: `${channel.type} comment` })
  const [conversation] = await db.insert('conversations', {
    workspace_id: channel.workspace_id,
    contact_id: contact.id,
    channel_id: channel.id,
    channel_type: channel.type,
    status: 'open',
    handled_by: 'human',
    needs_human: false,
    assignee_id: null,
    ai_agent_id: null,
    unread_count: 0,
    last_message_at: nowIso(),
    last_message_preview: text.slice(0, 140),
    last_inbound_at: comment.created_at,
    tags: ['from-comment'],
    snoozed_until: null,
    priority: 'normal',
    subject: `Re: comment on “${comment.post_title}”`,
  })
  await db.insert('messages', [
    { workspace_id: channel.workspace_id, conversation_id: conversation.id, direction: 'inbound', sender_type: 'system', sender_id: null, kind: 'text', body: `Private reply to comment: “${comment.body}”`, attachments: [], status: 'delivered', meta: {} },
    { workspace_id: channel.workspace_id, conversation_id: conversation.id, direction: 'outbound', sender_type: 'human', sender_id: null, kind: 'text', body: text, attachments: [], status: 'sent', meta: {} },
  ])
  await db.update('comments', commentId, { status: 'replied', contact_id: contact.id })
  return conversation
}
