// REAL adapters for channels, ads, telephony and embeddings.
// Each is wired to the provider's HTTP API shape; methods not yet implemented throw a clear error so
// switching a provider to ADAPTER_MODE_*=real fails loudly instead of silently.
// Fill these in per provider — no UI or handler changes are required.

import type { AdPlatform, ChannelType } from '../../core/channels.ts'
import type { AdsAdapter, ChannelAdapter, EmbeddingAdapter, TelephonyAdapter } from '../../core/adapters/types.ts'

const todo = (what: string): never => {
  throw new Error(`${what} is not implemented yet. Set the matching ADAPTER_MODE_* secret to "mock" or implement it in _shared/adapters/real/stubs.ts`)
}

const GRAPH = 'https://graph.facebook.com/v21.0'

export function realChannel(type: ChannelType): ChannelAdapter {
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

export const realEmbeddings: EmbeddingAdapter = {
  // Must return EMBEDDING_DIM (1024) floats to match knowledge_items.embedding.
  embed: async () => todo('Embedding provider'),
}
