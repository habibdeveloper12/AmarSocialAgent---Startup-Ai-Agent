// REAL adapters for channels, ads, telephony and embeddings.
// Each is wired to the provider's HTTP API shape; methods not yet implemented throw a clear error so
// switching a provider to ADAPTER_MODE_*=real fails loudly instead of silently.
// Fill these in per provider — no UI or handler changes are required.

import type { AdPlatform, ChannelType } from '../../core/channels.ts'
import type { AdsAdapter, ChannelAdapter, TelephonyAdapter } from '../../core/adapters/types.ts'
import { createMockAdapters } from '../../core/adapters/mock.ts'
import * as meta from '../../meta.ts'
import { MetaError } from '../../meta.ts'
import type { EmailSecret } from '../../email.ts'

const todo = (what: string): never => {
  throw new Error(`${what} is not implemented yet. Set the matching ADAPTER_MODE_* secret to "mock" or implement it in _shared/adapters/real/stubs.ts`)
}

const GRAPH = `https://graph.facebook.com/${meta.GRAPH_VERSION}`

/** Channels with a real implementation (used when the provider is configured). */
export const REAL_CHANNEL_TYPES = new Set<ChannelType>(['facebook', 'instagram'])

// Seeded demo channels have no stored token ('mock-token'): they keep the simulated behaviour.
const demoChannel = (type: ChannelType) => createMockAdapters().channel(type)

const fail = (e: unknown) => ({
  ok: false as const,
  error: e instanceof Error ? e.message : String(e),
  retryable: e instanceof MetaError ? e.retryable : true,
  reconnect: e instanceof MetaError ? e.isAuth : false,
})

/** Facebook Pages + Instagram (via Facebook Login): messages, comments and publishing through the Graph API. */
export function metaChannel(type: 'facebook' | 'instagram'): ChannelAdapter {
  return {
    type,
    listAccounts: async () => todo('Listing accounts here (use the meta-connect function)'),
    async publish(input) {
      if (input.token === 'mock-token') return demoChannel(type).publish(input)
      if (input.mediaUrls.some((u) => !/^https:\/\//.test(u))) {
        return { ok: false, error: 'Some media isn’t uploaded to your library yet (it was added before uploads were enabled). Remove it and upload it again.', retryable: false }
      }
      try {
        const id = type === 'instagram'
          ? await meta.publishToInstagram(input.accountId, input.token, input.body, input.mediaUrls, input.postType)
          : await meta.publishToPage(input.accountId, input.token, input.body, input.mediaUrls, input.postType)
        // First comment is best effort: the post is already live if it fails.
        if (input.firstComment?.trim() && input.postType !== 'story') await meta.addFirstComment(type, id, input.firstComment, input.token).catch(() => undefined)
        return { ok: true, external_id: id }
      } catch (e) {
        return fail(e)
      }
    },
    async sendMessage(input) {
      if (input.token === 'mock-token') return demoChannel(type).sendMessage(input)
      if (!input.to) return { ok: false, error: 'This contact has no Messenger/Instagram id to reply to.' }
      if ((input.attachments ?? []).some((a) => !/^https:\/\//.test(a.url))) {
        return { ok: false, error: 'An attachment didn’t finish uploading. Remove it and attach it again.' }
      }
      try {
        const id = await meta.sendDm(input.token, input.to, input.body, (input.attachments ?? []).map((a) => ({ type: a.type, url: a.url })), { quickReplies: input.quickReplies, humanAgent: input.humanAgent })
        return { ok: true, external_id: id }
      } catch (e) {
        return fail(e)
      }
    },
    async replyToComment(input) {
      if (input.token === 'mock-token') return demoChannel(type).replyToComment(input)
      try {
        await meta.replyToComment(type, input.commentId, input.body, input.token)
        return { ok: true }
      } catch (e) {
        return fail(e)
      }
    },
    async privateReply(input) {
      if (input.token === 'mock-token') return { ok: true }
      try {
        const r = await meta.sendPrivateReply(input.token, input.commentId, input.body)
        return { ok: true, recipientId: r.recipientId }
      } catch (e) {
        return fail(e)
      }
    },
    async moderateComment(input) {
      if (input.token === 'mock-token') return demoChannel(type).moderateComment(input)
      await meta.moderateComment(type, input.commentId, input.action, input.token)
      return { ok: true }
    },
  }
}

/** Email over IMAP/SMTP. The channel "token" is the decrypted EmailSecret JSON. Receiving happens in email-poll. */
export function emailChannel(): ChannelAdapter {
  const notSupported = async () => ({ ok: false, error: 'Email has no posts or comments.' })
  return {
    type: 'email',
    listAccounts: async () => todo('Listing accounts here (use the email-connect function)'),
    publish: notSupported,
    replyToComment: notSupported,
    moderateComment: async () => ({ ok: false }),
    async sendMessage(input) {
      if (input.token === 'mock-token') return createMockAdapters().channel('email').sendMessage(input)
      if (!input.to.includes('@')) return { ok: false, error: 'This contact has no email address to reply to.' }
      // Mail libraries are loaded only when an email is actually sent (keeps other functions light).
      const { sendEmail, friendlyMailError } = await import('../../email.ts')
      try {
        const secret = JSON.parse(input.token) as EmailSecret
        const id = await sendEmail(secret, {
          to: input.to,
          subject: input.email?.subject ?? 'Message',
          text: input.body,
          inReplyTo: input.email?.inReplyTo,
          references: input.email?.references,
          attachments: (input.attachments ?? []).map((a) => ({ filename: a.name, href: a.url })),
        })
        return { ok: true, external_id: id }
      } catch (e) {
        const msg = friendlyMailError(e, 'SMTP')
        return { ok: false, error: msg, reconnect: /rejected/.test(msg) }
      }
    },
  }
}

/** WhatsApp Cloud API. accountId = phone number id; token = the business's access token. */
export function whatsappChannel(): ChannelAdapter {
  const notSupported = async () => ({ ok: false, error: 'WhatsApp has no posts or comments.' })
  const send = async (accountId: string, token: string, payload: Record<string, unknown>) => {
    const res = await fetch(`${GRAPH}/${accountId}/messages`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ messaging_product: 'whatsapp', ...payload }) })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      const code = json.error?.code
      // 131047: outside the 24-hour window — a template is required.
      const msg = code === 131047 ? 'More than 24 hours since the customer’s last message: send an approved template instead.' : json.error?.error_data?.details ?? json.error?.message ?? `WhatsApp error ${res.status}`
      throw Object.assign(new Error(msg), { reconnect: code === 190 })
    }
    return json.messages?.[0]?.id as string | undefined
  }
  return {
    type: 'whatsapp',
    listAccounts: async () => todo('Listing accounts here (use the whatsapp function)'),
    publish: notSupported,
    replyToComment: notSupported,
    moderateComment: async () => ({ ok: false }),
    async sendMessage({ accountId, token, to, body, attachments, template }) {
      if (token === 'mock-token') return createMockAdapters().channel('whatsapp').sendMessage({ accountId, token, to, body, attachments, template })
      try {
        let id: string | undefined
        if (template) {
          // template = name, or JSON {name, language, params} for templates with {{1}}… variables
          const t = template.startsWith('{') ? JSON.parse(template) : { name: template, language: 'en_AU', params: [] }
          id = await send(accountId, token, { to, type: 'template', template: { name: t.name, language: { code: t.language }, ...(t.params?.length ? { components: [{ type: 'body', parameters: t.params.map((p: string) => ({ type: 'text', text: p })) }] } : {}) } })
          return { ok: true, external_id: id }
        }
        for (const a of attachments ?? []) {
          const kind = a.type === 'image' ? 'image' : a.type === 'video' ? 'video' : a.type === 'audio' ? 'audio' : 'document'
          id = await send(accountId, token, { to, type: kind, [kind]: { link: a.url, ...(kind === 'document' ? { filename: a.name } : {}) } })
        }
        if (body.trim()) id = await send(accountId, token, { to, type: 'text', text: { body: body.slice(0, 4096), preview_url: true } })
        return { ok: true, external_id: id }
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e), reconnect: !!(e as { reconnect?: boolean }).reconnect }
      }
    },
  }
}

export function realChannel(type: ChannelType): ChannelAdapter {
  if (type === 'facebook' || type === 'instagram') return metaChannel(type)
  if (type === 'whatsapp') return whatsappChannel()
  if (type === 'email') return emailChannel()
  return {
    type,
    async listAccounts(authCode) {
      if (type === 'facebook' || type === 'instagram') {
        // Exchange code → user token → /me/accounts (pages with page tokens)
        const tokenRes = await fetch(`${GRAPH}/oauth/access_token?client_id=${Deno.env.get('META_APP_ID')}&client_secret=${Deno.env.get('META_APP_SECRET')}&redirect_uri=${Deno.env.get('META_REDIRECT_URI')}&code=${authCode}`).then((r) => r.json())
        const pages = await fetch(`${GRAPH}/me/accounts?fields=id,name,username,fan_count,picture&access_token=${tokenRes.access_token}`).then((r) => r.json())
        return (pages.data ?? []).map((p: any) => ({ external_id: p.id, name: p.name, handle: p.username ? `@${p.username}` : '', avatar_url: p.picture?.data?.url ?? null, followers: p.fan_count ?? 0 }))
      }
      return todo(`${type} OAuth`)
    },
    async publish({ accountId, token, body }) {
      if (type === 'facebook') {
        const res = await fetch(`${GRAPH}/${accountId}/feed`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: body, access_token: token }) })
        const json = await res.json()
        return res.ok ? { ok: true, external_id: json.id } : { ok: false, error: json.error?.message ?? 'Facebook error', retryable: res.status >= 500 }
      }
      return todo(`${type} publishing`)
    },
    async sendMessage({ accountId, token, to, body, template }) {
      if (type === 'whatsapp') {
        const payload = template
          ? { messaging_product: 'whatsapp', to, type: 'template', template: { name: template, language: { code: 'en_AU' } } }
          : { messaging_product: 'whatsapp', to, type: 'text', text: { body } }
        const res = await fetch(`${GRAPH}/${accountId}/messages`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(payload) })
        const json = await res.json()
        return res.ok ? { ok: true, external_id: json.messages?.[0]?.id } : { ok: false, error: json.error?.message }
      }
      if (type === 'telegram') {
        const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: to, text: body }) })
        return { ok: res.ok }
      }
      return todo(`${type} messaging`)
    },
    replyToComment: async () => todo(`${type} comment replies`),
    moderateComment: async () => todo(`${type} comment moderation`),
  }
}

export function realAds(platform: AdPlatform): AdsAdapter {
  return {
    platform,
    listAccounts: async () => todo(`${platform} ads account listing`),
    fetchDailyMetrics: async () => todo(`${platform} ads insights`),
    setCampaignStatus: async () => todo(`${platform} campaign status`),
    setBudget: async () => todo(`${platform} campaign budget`),
    createCampaign: async () => todo(`${platform} campaign creation`),
  }
}

export const realTelephony: TelephonyAdapter = {
  searchNumbers: async () => todo('Telephony number search'),
  purchaseNumber: async () => todo('Telephony number purchase'),
  placeCall: async () => todo('Telephony outbound call'),
  sendSms: async () => todo('Telephony SMS'),
  analyseCall: async () => todo('Call analysis'),
}
