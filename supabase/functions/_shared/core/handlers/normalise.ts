// Webhook normalisation: every channel's inbound payload is converted into one shared shape
// before it touches the database.

import type { ChannelType } from '../channels.ts'
import type { Attachment } from '../types.ts'

export interface NormalisedMessage {
  kind: 'message'
  channel_type: ChannelType
  account_external_id: string
  /** Platform message id (Meta mid / email Message-ID) for de-duplicating webhook retries. */
  message_external_id?: string
  /** Email subject: becomes the conversation subject. */
  subject?: string
  sender_external_id: string
  sender_name: string
  sender_handle: string
  sender_phone?: string | null
  sender_email?: string | null
  text: string
  attachments: Attachment[]
  sent_at: string
}

export interface NormalisedComment {
  kind: 'comment'
  channel_type: ChannelType
  account_external_id: string
  comment_external_id: string
  post_external_id: string | null
  post_title: string
  author_external_id: string
  author_name: string
  text: string
  parent_external_id: string | null
  sent_at: string
}

export type NormalisedEvent = NormalisedMessage | NormalisedComment

/** Converts raw platform payloads (shape varies per platform) into normalised events. */
export function normaliseWebhook(channel: ChannelType, payload: any): NormalisedEvent[] {
  const now = new Date().toISOString()
  switch (channel) {
    case 'facebook':
    case 'instagram': {
      // Meta: { entry: [{ id, messaging: [...], changes: [{ field: 'feed'|'comments', value }] }] }
      const out: NormalisedEvent[] = []
      for (const entry of payload?.entry ?? []) {
        const accountId = String(entry.id)
        for (const m of entry.messaging ?? []) {
          // Echoes are our own outgoing messages; reads/deliveries/reactions carry no content.
          if (m.message?.is_echo || String(m.sender?.id) === accountId) continue
          const rawAtts: any[] = m.message?.attachments ?? []
          const mention = rawAtts.some((a) => a.type === 'story_mention')
          const storyReply = m.message?.reply_to?.story
          let text = m.message?.text ?? m.postback?.title ?? ''
          // Instagram: story mentions arrive as an attachment; story replies carry the story they answer.
          if (mention && !text) text = '📣 Mentioned you in their story'
          if (storyReply) text = `↩️ Replied to your story: ${text}`
          const attachments: Attachment[] = [
            ...rawAtts.filter((a: any) => a.payload?.url).map((a: any): Attachment => ({
              type: a.type === 'image' || a.type === 'story_mention' ? 'image' : a.type === 'audio' ? 'audio' : a.type === 'video' || a.type === 'ig_reel' || a.type === 'reel' ? 'video' : 'file',
              url: a.payload.url, name: a.type === 'story_mention' ? 'Story mention' : a.type,
            })),
            ...(storyReply?.url ? [{ type: 'image' as const, url: storyReply.url, name: 'Your story' }] : []),
          ]
          if (!text && !attachments.length) continue
          out.push({
            kind: 'message',
            channel_type: channel,
            account_external_id: accountId,
            message_external_id: m.message?.mid ?? (m.postback ? `postback:${m.timestamp}:${m.sender?.id}` : undefined),
            sender_external_id: String(m.sender?.id),
            sender_name: m.sender?.name ?? (channel === 'instagram' ? 'Instagram user' : 'Facebook user'),
            sender_handle: m.sender?.username ?? '',
            text,
            attachments,
            sent_at: m.timestamp ? new Date(m.timestamp).toISOString() : now,
          })
        }
        for (const c of entry.changes ?? []) {
          if (c.field !== 'feed' && c.field !== 'comments') continue
          const v = c.value ?? {}
          if (c.field === 'feed' && (v.item !== 'comment' || (v.verb && v.verb !== 'add'))) continue
          // Skip comments written by the Page / Instagram account itself (our replies).
          if (String(v.from?.id) === accountId) continue
          const postId = v.post_id ?? v.media?.id ?? null
          out.push({
            kind: 'comment',
            channel_type: channel,
            account_external_id: accountId,
            comment_external_id: String(v.comment_id ?? v.id),
            post_external_id: postId,
            post_title: v.post_title ?? (channel === 'instagram' ? 'Instagram post' : 'Facebook post'),
            author_external_id: String(v.from?.id),
            author_name: v.from?.name ?? (v.from?.username ? `@${v.from.username}` : 'User'),
            text: v.message ?? v.text ?? '',
            // Facebook sets parent_id to the post id for top-level comments.
            parent_external_id: v.parent_id && v.parent_id !== postId ? v.parent_id : null,
            sent_at: typeof v.created_time === 'number' ? new Date(v.created_time * 1000).toISOString() : now,
          })
        }
      }
      return out
    }
    case 'whatsapp': {
      // WhatsApp Cloud API: entry[].changes[].value.messages[] + contacts[]
      const out: NormalisedEvent[] = []
      for (const entry of payload?.entry ?? []) {
        for (const ch of entry.changes ?? []) {
          const v = ch.value ?? {}
          const contact = v.contacts?.[0]
          for (const m of v.messages ?? []) {
            // Media arrives as an id; the webhook downloads it (wa-media:<id>) and stores it in our bucket.
            const media = m.image ?? m.audio ?? m.video ?? m.document ?? m.sticker
            const kind: Attachment['type'] = m.image || m.sticker ? 'image' : m.audio ? 'audio' : m.video ? 'video' : 'file'
            const name = m.document?.filename ?? (m.audio ? 'Voice note' : m.image ? 'Photo' : m.video ? 'Video' : m.sticker ? 'Sticker' : 'File')
            const text = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? media?.caption
              ?? (m.location ? `📍 Location: ${m.location.name ?? ''} https://maps.google.com/?q=${m.location.latitude},${m.location.longitude}` : '')
            out.push({
              kind: 'message',
              channel_type: 'whatsapp',
              account_external_id: String(v.metadata?.phone_number_id ?? entry.id),
              message_external_id: m.id,
              sender_external_id: String(m.from),
              sender_name: contact?.profile?.name ?? m.from,
              sender_handle: m.from,
              sender_phone: `+${m.from}`,
              text: text || (m.type === 'unsupported' ? '(Unsupported message type)' : ''),
              attachments: media?.id ? [{ type: kind, url: `wa-media:${media.id}`, name, ...(m.audio ? { duration: m.audio.duration } : {}) }] : [],
              sent_at: m.timestamp ? new Date(Number(m.timestamp) * 1000).toISOString() : now,
            })
          }
        }
      }
      return out
    }
    case 'telegram': {
      const m = payload?.message
      if (!m) return []
      return [{
        kind: 'message',
        channel_type: 'telegram',
        account_external_id: String(payload.bot_id ?? 'bot'),
        sender_external_id: String(m.from?.id),
        sender_name: [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ') || 'Telegram user',
        sender_handle: m.from?.username ? `@${m.from.username}` : '',
        text: m.text ?? m.caption ?? '',
        attachments: [],
        sent_at: m.date ? new Date(m.date * 1000).toISOString() : now,
      }]
    }
    case 'sms': {
      // Twilio-style form payload
      return [{
        kind: 'message',
        channel_type: 'sms',
        account_external_id: String(payload.To),
        sender_external_id: String(payload.From),
        sender_name: String(payload.From),
        sender_handle: String(payload.From),
        sender_phone: String(payload.From),
        text: String(payload.Body ?? ''),
        attachments: [],
        sent_at: now,
      }]
    }
    case 'email': {
      return [{
        kind: 'message',
        channel_type: 'email',
        account_external_id: String(payload.to),
        sender_external_id: String(payload.from_email),
        sender_name: payload.from_name ?? payload.from_email,
        sender_handle: payload.from_email,
        sender_email: payload.from_email,
        text: payload.text ?? '',
        attachments: [],
        sent_at: now,
      }]
    }
    default: {
      // Generic shape used by live chat, X, TikTok, YouTube, LinkedIn, GBP, Pinterest mocks
      if (payload?.kind === 'comment') {
        return [{
          kind: 'comment',
          channel_type: channel,
          account_external_id: String(payload.account_id ?? ''),
          comment_external_id: String(payload.id ?? crypto.randomUUID()),
          post_external_id: payload.post_id ?? null,
          post_title: payload.post_title ?? 'Post',
          author_external_id: String(payload.author_id ?? payload.author_name),
          author_name: payload.author_name ?? 'User',
          text: payload.text ?? '',
          parent_external_id: payload.parent_id ?? null,
          sent_at: now,
        }]
      }
      return [{
        kind: 'message',
        channel_type: channel,
        account_external_id: String(payload?.account_id ?? ''),
        sender_external_id: String(payload?.sender_id ?? payload?.sender_name ?? 'visitor'),
        sender_name: payload?.sender_name ?? 'Website visitor',
        sender_handle: payload?.sender_handle ?? '',
        sender_email: payload?.email ?? null,
        text: payload?.text ?? '',
        attachments: payload?.attachments ?? [],
        sent_at: now,
      }]
    }
  }
}
