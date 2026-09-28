// Outbound actions that go through a channel adapter: agent replies, comment replies, publishing.

import { messagingWindowState } from '../channels.ts'
import { f, nowIso } from '../db.ts'
import type { Attachment, Message } from '../types.ts'
import type { HandlerContext } from './context.ts'
import { deliverMessage, flagReconnect } from './deliver.ts'
import { ownReply } from './inbound.ts'

export async function sendAgentMessage(
  ctx: HandlerContext,
  input: { conversationId: string; body: string; senderId: string | null; attachments?: Attachment[]; template?: string | null; note?: boolean },
): Promise<Message> {
  const { db } = ctx
  const conv = await db.get('conversations', input.conversationId)
  if (!conv) throw new Error('Conversation not found')

  if (input.note) {
    const [note] = await db.insert('messages', {
      workspace_id: conv.workspace_id, conversation_id: conv.id, direction: 'outbound', sender_type: 'human', sender_id: input.senderId,
      kind: 'note', body: input.body, attachments: [], status: 'sent', meta: {},
    })
    return note
  }

  const window = messagingWindowState(conv.channel_type, conv.last_inbound_at, ctx.now())
  // Messenger/Instagram: a human agent may still reply for 7 days after the customer's last message (HUMAN_AGENT tag).
  const sinceInbound = conv.last_inbound_at ? (ctx.now().getTime() - new Date(conv.last_inbound_at).getTime()) / 36e5 : Infinity
  const humanAgent = !window.open && (conv.channel_type === 'facebook' || conv.channel_type === 'instagram') && sinceInbound <= 7 * 24 && !!input.senderId
  if (!window.open && !input.template && !humanAgent) {
    throw new Error(conv.channel_type === 'facebook' || conv.channel_type === 'instagram'
      ? 'More than 7 days have passed since this customer’s last message, so Meta no longer allows a reply here.'
      : 'The messaging window has closed. Send an approved template message instead.')
  }
  const [msg] = await db.insert('messages', {
    workspace_id: conv.workspace_id, conversation_id: conv.id, direction: 'outbound', sender_type: 'human', sender_id: input.senderId,
    kind: input.template ? 'template' : input.attachments?.length ? (input.attachments[0].type as Message['kind']) : 'text',
    body: input.body, attachments: input.attachments ?? [], status: 'queued', meta: input.template ? { template: input.template } : {},
  })
  const updated = await deliverMessage(ctx, conv, msg, { ...input, humanAgent })
  await db.update('conversations', conv.id, {
    last_message_at: nowIso(),
    last_message_preview: input.body.slice(0, 140),
    unread_count: 0,
    needs_human: false,
    assignee_id: conv.assignee_id ?? input.senderId,
  })
  // The message stays in the thread marked "failed"; the error tells the agent why.
  if (updated.status === 'failed') throw new Error(`Not delivered: ${updated.meta.error ?? 'the platform rejected the message'}`)
  return updated
}

export async function replyToComment(ctx: HandlerContext, input: { commentId: string; body: string }) {
  const { db, adapters } = ctx
  const comment = await db.get('comments', input.commentId)
  if (!comment) throw new Error('Comment not found')
  const channel = await db.get('channels', comment.channel_id)
  const res = await adapters.channel(comment.channel_type).replyToComment({
    accountId: channel?.external_id ?? '', token: await ctx.getChannelToken(comment.channel_id), commentId: comment.external_id ?? comment.id, body: input.body,
  })
  if (res.reconnect && channel) await flagReconnect(ctx, channel.id, res.error)
  if (!res.ok) throw new Error(res.error ?? 'Reply failed')
  const [reply] = await db.insert('comments', ownReply(comment, channel?.name ?? 'Us', input.body))
  await db.update('comments', comment.id, { status: 'replied' })
  return reply
}

export async function moderateComment(ctx: HandlerContext, input: { commentId: string; action: 'hide' | 'unhide' | 'delete' | 'like' | 'unlike' }) {
  const { db, adapters } = ctx
  const comment = await db.get('comments', input.commentId)
  if (!comment) throw new Error('Comment not found')
  const channel = await db.get('channels', comment.channel_id)
  await adapters.channel(comment.channel_type).moderateComment({ accountId: channel?.external_id ?? '', token: await ctx.getChannelToken(comment.channel_id), commentId: comment.external_id ?? comment.id, action: input.action })
  const patch =
    input.action === 'hide' ? { status: 'hidden' as const }
    : input.action === 'unhide' ? { status: 'unreplied' as const }
    : input.action === 'delete' ? { status: 'deleted' as const }
    : { liked: input.action === 'like' }
  return db.update('comments', comment.id, patch)
}

const MAX_ATTEMPTS = 3

/** Publishes every target of one post via its channel adapter. Retries transient failures. */
export async function publishPost(ctx: HandlerContext, postId: string) {
  const { db, adapters } = ctx
  const post = await db.get('posts', postId)
  if (!post) throw new Error('Post not found')
  const targets = await db.list('post_targets', { filters: [f.eq('post_id', postId)] })
  const media = post.media_ids.length ? await db.list('media_assets', { filters: [f.in('id', post.media_ids)] }) : []
  let failures = 0
  for (const t of targets) {
    if (t.status === 'published') continue
    await db.update('post_targets', t.id, { status: 'publishing' })
    const channel = await db.get('channels', t.channel_id)
    if (!channel || channel.status === 'disconnected' || channel.status === 'error') {
      failures++
      await db.update('post_targets', t.id, { status: 'failed', error: `${channel?.name ?? 'Channel'} is not connected`, attempts: t.attempts + 1 })
      continue
    }
    const res = await adapters.channel(t.channel_type).publish({
      accountId: channel.external_id, token: await ctx.getChannelToken(channel.id), body: t.body_override ?? post.body, mediaUrls: media.map((m) => m.url), postType: post.post_type,
      firstComment: post.first_comment,
    })
    const attempts = t.attempts + 1
    if (res.reconnect) await flagReconnect(ctx, channel.id, res.error)
    if (res.ok) {
      await db.update('post_targets', t.id, { status: 'published', external_id: res.external_id ?? null, error: null, attempts, published_at: nowIso() })
    } else if (res.retryable && attempts < MAX_ATTEMPTS) {
      // Leave it scheduled for the next scheduler tick (exponential backoff: 2^attempts minutes).
      await db.update('post_targets', t.id, { status: 'scheduled', error: `${res.error} — retry ${attempts}/${MAX_ATTEMPTS - 1} queued`, attempts })
      failures++
    } else {
      failures++
      await db.update('post_targets', t.id, { status: 'failed', error: res.error ?? 'Unknown error', attempts })
    }
  }
  const after = await db.list('post_targets', { filters: [f.eq('post_id', postId)] })
  const allPublished = after.every((t) => t.status === 'published')
  const anyFailed = after.some((t) => t.status === 'failed')
  const patch = allPublished
    ? { status: 'published' as const, published_at: nowIso(), error: null }
    : anyFailed
      ? { status: 'failed' as const, error: after.find((t) => t.error)?.error ?? 'Publishing failed' }
      : { status: 'scheduled' as const }
  const updated = await db.update('posts', postId, patch)
  if (anyFailed) {
    await db.insert('notifications', { workspace_id: post.workspace_id, user_id: null, type: 'post_failed', title: 'A post failed to publish', body: patch.error ?? '', link: '/publisher?status=failed', read: false })
  }
  return { post: updated, failures }
}

/** Scheduler tick: publish every scheduled post that is due. */
export async function runScheduler(ctx: HandlerContext, workspaceId?: string) {
  const filters = [f.eq('status', 'scheduled'), f.lte('scheduled_at', ctx.now().toISOString())]
  if (workspaceId) filters.push(f.eq('workspace_id', workspaceId))
  const due = await ctx.db.list('posts', { filters, limit: 50 })
  const results = []
  for (const p of due) results.push(await publishPost(ctx, p.id))
  return { processed: due.length, failed: results.filter((r) => r.failures > 0).length }
}
