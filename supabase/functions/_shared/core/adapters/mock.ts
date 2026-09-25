// MOCK adapters: realistic behaviour with no network access.

import type { AdPlatform, ChannelType } from '../channels.ts'
import { CHANNELS } from '../channels.ts'
import { mockEmbed } from '../embedding.ts'
import type { Adapters, AdsAdapter, ChannelAdapter, LlmAdapter, TelephonyAdapter } from './types.ts'

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))
const rid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 12)}`

function mockChannel(type: ChannelType): ChannelAdapter {
  const def = CHANNELS[type]
  return {
    type,
    async listAccounts() {
      await delay(600)
      return ['Main', 'Sydney', 'Melbourne'].map((b, i) => ({
        external_id: rid(type),
        name: `${b} ${def.accountNoun}`,
        handle: `@demo_${type}_${i + 1}`,
        avatar_url: null,
        followers: 1200 + i * 3400,
      }))
    },
    async publish({ body }) {
      await delay(300)
      if (def.charLimit && body.length > def.charLimit) {
        return { ok: false, error: `Text exceeds the ${def.charLimit.toLocaleString('en-AU')} character limit for ${def.shortLabel}`, retryable: false }
      }
      // Lets demos trigger a failure path on purpose.
      if (/#fail\b/i.test(body)) return { ok: false, error: `${def.shortLabel} API returned 500 (temporary error)`, retryable: true }
      return { ok: true, external_id: rid('post') }
    },
    async sendMessage() {
      await delay(150)
      return { ok: true, external_id: rid('msg') }
    },
    async replyToComment() {
      await delay(150)
      return { ok: true }
    },
    async moderateComment() {
      await delay(100)
      return { ok: true }
    },
  }
}

function firstSentences(text: string, n: number) {
  return text.split(/(?<=[.!?])\s+/).slice(0, n).join(' ')
}

function mockWriting(prompt: string): string {
  const idx = prompt.indexOf(':')
  const body = idx >= 0 ? prompt.slice(idx + 1).trim() : ''
  const cmd = prompt.slice(0, idx >= 0 ? idx : prompt.length).toLowerCase()
  if (cmd.startsWith('hashtags')) {
    const words = body.toLowerCase().match(/[a-z]{5,}/g) ?? ['smallbusiness']
    return [...new Set(words)].slice(0, 5).map((w) => `#${w}`).concat(['#Australia', '#SupportLocal']).join(' ')
  }
  if (cmd.startsWith('translate')) {
    const lang = cmd.replace('translate', '').replace(/to/, '').trim() || 'spanish'
    return `[${lang.slice(0, 2).toUpperCase()}] ${body}`
  }
  if (cmd.includes('professional')) return body.replace(/!+/g, '.').replace(/[\u{1F300}-\u{1FAFF}]/gu, '').trim() + ' Get in touch with our team to learn more.'
  if (cmd.includes('friendly') || cmd.includes('playful')) return `✨ ${body.replace(/[.!]+$/, '')}! 🎉 We’d love to see you soon.`
  if (cmd.includes('short')) return firstSentences(body, 1)
  if (cmd.startsWith('suggest reply')) {
    if (/price|cost|how much/i.test(body)) return 'Great question! Pricing depends on your needs — we’ve sent you a DM with the details. 😊'
    if (/bad|terrible|worst|disappoint/i.test(body)) return 'We’re really sorry to hear this. Please send us a DM so we can make it right.'
    return 'Thanks so much for the lovely comment! We really appreciate your support. 🧡'
  }
  if (cmd.startsWith('summarise')) return 'Customer enquired about services and pricing, shared their availability, and agreed to a follow-up.'
  const topic = body || 'our latest update'
  return `${topic.charAt(0).toUpperCase() + topic.slice(1).replace(/[.!]+$/, '')}. We’ve been working hard behind the scenes to bring you something special — tap the link to find out more! 🙌`
}

export const mockLlm: LlmAdapter = {
  async complete({ messages, context }) {
    await delay(400)
    const last = [...messages].reverse().find((m) => m.role === 'user')?.content ?? ''
    if (/^(rewrite|caption|hashtags|translate|suggest reply|summarise)/i.test(last)) return { text: mockWriting(last), confidence: 0.92 }
    const kb = context?.knowledge ?? []
    const top = kb[0]
    const warm = (context?.tone ?? 50) > 60
    if (!top || top.similarity < 0.12) {
      return {
        text: 'Thanks for your message! I want to make sure you get the right answer, so I’ll check with the team and come back to you shortly.',
        confidence: 0.34,
      }
    }
    const opener = warm ? 'Great question! ' : ''
    const closer = warm ? ' Is there anything else I can help with? 😊' : ' Would you like me to book a time for you?'
    const confidence = Math.min(0.97, 0.45 + top.similarity * 1.1)
    return { text: `${opener}${firstSentences(top.content, 2)}${closer}`, confidence: Math.round(confidence * 100) / 100 }
  },
}

function mockAds(platform: AdPlatform): AdsAdapter {
  return {
    platform,
    async listAccounts() {
      await delay(600)
      const n = () => Math.floor(1e8 + Math.random() * 9e8)
      return [
        { external_id: `act_${n()}`, name: 'Business Ads Account', currency: 'AUD' },
        { external_id: `act_${n()}`, name: 'Promotions Account', currency: 'AUD' },
      ]
    },
    async fetchDailyMetrics({ dailyBudget }) {
      const spend = Math.round(dailyBudget * (0.7 + Math.random() * 0.35) * 100) / 100
      const impressions = Math.round(spend * (60 + Math.random() * 80))
      const clicks = Math.round(impressions * (0.008 + Math.random() * 0.025))
      const leads = Math.round(clicks * (0.05 + Math.random() * 0.12))
      return { spend, impressions, clicks, leads, revenue: Math.round(leads * (80 + Math.random() * 220)) }
    },
    async setCampaignStatus() {
      await delay(200)
      return { ok: true }
    },
    async setBudget() {
      await delay(200)
      return { ok: true }
    },
    async createCampaign() {
      await delay(500)
      return { external_id: rid('cmp'), status: 'in_review' as const }
    },
  }
}

export const mockTelephony: TelephonyAdapter = {
  async searchNumbers({ country, areaCode, type }) {
    await delay(500)
    const prefix = type === 'toll_free' ? '+61 1800' : type === 'mobile' ? '+61 4' : `+61 ${areaCode ?? '2'}`
    const four = () => String(Math.floor(1000 + Math.random() * 8999))
    return Array.from({ length: 6 }, () => ({
      number: `${prefix} ${four()} ${four()}`,
      friendly_name: `${country} ${type.replace('_', '-')}`,
      monthly_cost: type === 'toll_free' ? 25 : type === 'mobile' ? 15 : 8,
    }))
  },
  async purchaseNumber() {
    await delay(600)
    return { ok: true, sid: rid('PN') }
  },
  async placeCall() {
    await delay(300)
    return { call_sid: rid('CA') }
  },
  async sendSms() {
    await delay(150)
    return { ok: true }
  },
  async analyseCall({ transcript }) {
    const text = transcript.map((l) => l.text).join(' ').toLowerCase()
    const sentiment = /not interested|annoyed|cancel|too expensive|stop calling/.test(text)
      ? 'negative'
      : /great|perfect|thanks|lovely|booked|awesome/.test(text)
        ? 'positive'
        : 'neutral'
    const first = transcript.find((l) => l.speaker === 'contact')?.text ?? 'general enquiry'
    return { summary: `Caller said: “${first.slice(0, 90)}”. The agent answered their questions and agreed on next steps.`, sentiment }
  },
}

export function createMockAdapters(): Adapters {
  return {
    channel: mockChannel,
    ads: mockAds,
    llm: mockLlm,
    embeddings: { embed: async (t) => mockEmbed(t) },
    telephony: mockTelephony,
  }
}
