// Imports recent history for a connected Facebook Page / Instagram account: conversations (with
// messages), posts and their comments. Idempotent — everything is de-duplicated by platform id —
// and quiet: history never triggers AI replies or notifications (webhooks handle new activity).

import { f } from './core/db.ts'
import { classifySentiment } from './core/sentiment.ts'
import type { Channel } from './core/types.ts'
import type { HandlerContext } from './core/handlers/context.ts'
import { resolveContact } from './core/handlers/inbound.ts'
import { accountStats, graph, MetaError } from './meta.ts'

const LIMIT = 25

type Att = { type: 'image' | 'video' | 'audio' | 'file'; url: string; name: string }
const attachmentsOf = (m: any): Att[] =>
  (m.attachments?.data ?? []).map((a: any) => {
    const url = a.image_data?.url ?? a.video_data?.url ?? a.file_url ?? a.payload?.url ?? ''
    const mime = String(a.mime_type ?? '')
    const type: Att['type'] = a.image_data || mime.startsWith('image') ? 'image' : a.video_data || mime.startsWith('video') ? 'video' : mime.startsWith('audio') ? 'audio' : 'file'
    return { type, url, name: a.name ?? type }
  }).filter((a: Att) => a.url)

export interface SyncResult { conversations: number; messages: number; posts: number; comments: number; errors: string[] }

export async function syncMetaChannel(ctx: HandlerContext, channel: Channel, token: string): Promise<SyncResult> {
  const out: SyncResult = { conversations: 0, messages: 0, posts: 0, comments: 0, errors: [] }
  const step = async (label: string, fn: () => Promise<void>) => {
    try { await fn() } catch (e) { out.errors.push(`${label}: ${e instanceof Error ? e.message : e}`) }
  }
  await step('insights', () => syncStats(ctx, channel, token))
  await step('conversations', () => syncConversations(ctx, channel, token, out))
  await step('posts', () => (channel.type === 'instagram' ? syncInstagramMedia(ctx, channel, token, out) : syncPagePosts(ctx, channel, token, out)))
  await ctx.db.update('channels', channel.id, { last_synced_at: new Date().toISOString() })
  return out
}

// ── Insights (Analytics) ─────────────────────────────────────────────────

async function syncStats(ctx: HandlerContext, channel: Channel, token: string) {
  const { db } = ctx
  const s = await accountStats(channel.type as 'facebook' | 'instagram', channel.external_id, token)
  await db.update('channels', channel.id, { followers: s.followers })
  const date = new Date().toISOString().slice(0, 10)
  const [row] = await db.list('channel_metrics_daily', { filters: [f.eq('channel_id', channel.id), f.eq('date', date)], limit: 1 })
  const patch = { followers: s.followers, reach: s.reach, impressions: s.impressions, engagement: s.engagement }
  if (row) await db.update('channel_metrics_daily', row.id, patch)
  else await db.insert('channel_metrics_daily', { workspace_id: channel.workspace_id, channel_id: channel.id, date, ...patch })
}

// ── Conversations ────────────────────────────────────────────────────────

async function syncConversations(ctx: HandlerContext, channel: Channel, token: string, out: SyncResult) {
  const { db } = ctx
  const ig = channel.type === 'instagram'
  // Instagram DMs are read through the linked Page's conversations endpoint.
  const res: any = await graph('me/conversations', {
    token,
    params: {
      platform: ig ? 'instagram' : 'messenger',
      fields: `id,updated_time,participants,messages.limit(20){id,message,created_time,from,to,attachments}`,
      limit: String(LIMIT),
    },
  })
  for (const c of res.data ?? []) {
    const participants: any[] = c.participants?.data ?? []
    const other = participants.find((p) => String(p.id) !== channel.external_id) ?? participants[0]
    if (!other) continue
    const msgs: any[] = [...(c.messages?.data ?? [])].reverse() // API returns newest first
    if (!msgs.length) continue
    const contact = await resolveContact(ctx, channel, {
      external_id: String(other.id),
      name: other.name || (other.username ? `@${other.username}` : ig ? 'Instagram user' : 'Facebook user'),
      handle: other.username ? `@${other.username}` : '',
      email: other.email ?? null,
    })
    const isOurs = (m: any) => String(m.from?.id) === channel.external_id
    const lastInbound = [...msgs].reverse().find((m) => !isOurs(m))
    const last = msgs[msgs.length - 1]
    const preview = (last.message || (attachmentsOf(last)[0] ? '📎 Attachment' : '')).slice(0, 140)

    // Message ids are unique per workspace: skip any we already hold (in any conversation).
    const known = new Set((await db.list('messages', { filters: [f.eq('workspace_id', channel.workspace_id), f.in('external_id', msgs.map((m) => m.id))], limit: 500 })).map((m) => m.external_id))
    const fresh = msgs.filter((m) => !known.has(m.id))

    const [existing] = await db.list('conversations', { filters: [f.eq('workspace_id', channel.workspace_id), f.eq('contact_id', contact.id), f.eq('channel_id', channel.id)], order: [{ column: 'last_message_at', ascending: false }], limit: 1 })
    if (!existing && !fresh.length) continue
    const conversation = existing
      ? await db.update('conversations', existing.id, { last_message_at: last.created_time, last_message_preview: preview, ...(lastInbound ? { last_inbound_at: lastInbound.created_time } : {}) })
      : (await db.insert('conversations', {
          workspace_id: channel.workspace_id, contact_id: contact.id, channel_id: channel.id, channel_type: channel.type,
          status: 'open', handled_by: 'human', needs_human: false, assignee_id: null, ai_agent_id: null, unread_count: 0,
          last_message_at: last.created_time, last_message_preview: preview, last_inbound_at: lastInbound?.created_time ?? null,
          tags: ['imported'], snoozed_until: null, priority: 'normal', subject: null,
        }))[0]
    if (!existing) out.conversations++

    const rows = fresh.map((m) => {
      const atts = attachmentsOf(m)
      const ours = isOurs(m)
      return {
        workspace_id: channel.workspace_id, conversation_id: conversation.id,
        direction: ours ? 'outbound' as const : 'inbound' as const,
        sender_type: ours ? 'human' as const : 'contact' as const, sender_id: ours ? null : contact.id,
        kind: atts[0]?.type === 'image' ? 'image' as const : atts[0]?.type === 'video' ? 'video' as const : atts[0]?.type === 'audio' ? 'audio' as const : 'text' as const,
        body: m.message ?? '', attachments: atts, status: ours ? 'sent' as const : 'delivered' as const, meta: {},
        external_id: m.id, created_at: m.created_time,
      }
    })
    if (rows.length) {
      await db.insert('messages', rows)
      out.messages += rows.length
    }
  }
}

// ── Posts + comments ─────────────────────────────────────────────────────

async function upsertImportedPost(ctx: HandlerContext, channel: Channel, p: { id: string; body: string; at: string; type: 'feed' | 'reel' | 'carousel' | 'video'; metrics: Record<string, number> }, out: SyncResult) {
  const { db } = ctx
  const [target] = await db.list('post_targets', { filters: [f.eq('channel_id', channel.id), f.eq('external_id', p.id)], limit: 1 })
  if (target) {
    await db.update('post_targets', target.id, { metrics: { ...target.metrics, ...p.metrics } })
    return target.post_id
  }
  const [post] = await db.insert('posts', {
    workspace_id: channel.workspace_id, body: p.body, post_type: p.type, status: 'published', scheduled_at: null, published_at: p.at,
    media_ids: [], created_by: null, approved_by: null, recurrence: 'none', first_comment: null, tags: ['imported'], error: null, approval_note: null,
    created_at: p.at,
  })
  await db.insert('post_targets', {
    workspace_id: channel.workspace_id, post_id: post.id, channel_id: channel.id, channel_type: channel.type, body_override: null,
    status: 'published', external_id: p.id, error: null, attempts: 1, published_at: p.at, metrics: p.metrics,
  })
  out.posts++
  return post.id
}

interface RawComment { id: string; text: string; authorId: string; authorName: string; at: string; replies: RawComment[] }

async function importComments(ctx: HandlerContext, channel: Channel, postId: string, postTitle: string, list: RawComment[], out: SyncResult, parentId: string | null = null) {
  const { db } = ctx
  for (const c of list) {
    const [dup] = await db.list('comments', { filters: [f.eq('channel_id', channel.id), f.eq('external_id', c.id)], limit: 1 })
    let id = dup?.id
    if (!dup) {
      const own = c.authorId === channel.external_id
      const ownReplied = c.replies.some((r) => r.authorId === channel.external_id)
      const [row] = await db.insert('comments', {
        workspace_id: channel.workspace_id, channel_id: channel.id, channel_type: channel.type, post_id: postId, post_title: postTitle,
        post_thumbnail: null, contact_id: null, parent_id: parentId, author_name: own ? channel.name : c.authorName, author_avatar: null,
        is_own: own, body: c.text, sentiment: own ? 'neutral' : classifySentiment(c.text),
        status: own || ownReplied ? 'replied' : 'unreplied', liked: false, ai_suggestion: null, rule_id: null,
        external_id: c.id, created_at: c.at,
      })
      id = row.id
      out.comments++
    }
    if (c.replies.length) await importComments(ctx, channel, postId, postTitle, c.replies, out, id!)
  }
}

const title = (text: string, fallback: string) => (text.trim() ? text.trim().replace(/\s+/g, ' ').slice(0, 80) : fallback)

async function syncPagePosts(ctx: HandlerContext, channel: Channel, token: string, out: SyncResult) {
  const cf = 'id,message,created_time,from{id,name}'
  const base = 'id,message,story,created_time,status_type,shares,reactions.summary(true).limit(0)'
  let res: any
  try {
    res = await graph(`${channel.external_id}/posts`, {
      token,
      params: { fields: `${base},comments.summary(true).limit(25){${cf},comments.limit(10){${cf}}}`, limit: String(LIMIT) },
    })
  } catch (e) {
    // Without pages_read_user_content, comments can't be read: import the posts alone and say why.
    if (!(e instanceof MetaError) || e.code !== 10) throw e
    out.errors.push('comments: the pages_read_user_content permission is missing — reconnect after adding it')
    res = await graph(`${channel.external_id}/published_posts`, { token, params: { fields: base, limit: String(LIMIT) } })
  }
  const map = (c: any): RawComment => ({ id: c.id, text: c.message ?? '', authorId: String(c.from?.id ?? ''), authorName: c.from?.name ?? 'Facebook user', at: c.created_time, replies: (c.comments?.data ?? []).map(map) })
  for (const p of res.data ?? []) {
    const body = p.message ?? p.story ?? ''
    const postId = await upsertImportedPost(ctx, channel, {
      id: p.id, body, at: p.created_time, type: /video/.test(p.status_type ?? '') ? 'video' : 'feed',
      metrics: { likes: p.reactions?.summary?.total_count ?? 0, comments: p.comments?.summary?.total_count ?? 0, shares: p.shares?.count ?? 0 },
    }, out)
    await importComments(ctx, channel, postId, title(body, 'Facebook post'), (p.comments?.data ?? []).map(map), out)
  }
}

async function syncInstagramMedia(ctx: HandlerContext, channel: Channel, token: string, out: SyncResult) {
  const cf = 'id,text,timestamp,username,from{id,username}'
  const res: any = await graph(`${channel.external_id}/media`, {
    token,
    params: { fields: `id,caption,media_type,media_product_type,timestamp,like_count,comments_count,comments.limit(25){${cf},replies.limit(10){${cf}}}`, limit: String(LIMIT) },
  })
  const map = (c: any): RawComment => ({ id: c.id, text: c.text ?? '', authorId: String(c.from?.id ?? ''), authorName: c.username ? `@${c.username}` : 'Instagram user', at: c.timestamp, replies: (c.replies?.data ?? []).map(map) })
  for (const m of res.data ?? []) {
    const body = m.caption ?? ''
    const postId = await upsertImportedPost(ctx, channel, {
      id: m.id, body, at: m.timestamp,
      type: m.media_product_type === 'REELS' ? 'reel' : m.media_type === 'CAROUSEL_ALBUM' ? 'carousel' : m.media_type === 'VIDEO' ? 'video' : 'feed',
      metrics: { likes: m.like_count ?? 0, comments: m.comments_count ?? 0 },
    }, out)
    await importComments(ctx, channel, postId, title(body, 'Instagram post'), (m.comments?.data ?? []).map(map), out)
  }
}
