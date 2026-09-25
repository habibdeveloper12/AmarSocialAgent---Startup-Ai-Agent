// Adapter contracts for every external platform. Each has a MOCK implementation
// (core/adapters/mock.ts, pure TS) and a REAL implementation (_shared/adapters/real/*.ts, Deno).
// Handlers only ever depend on these interfaces.

import type { AdPlatform, ChannelType } from '../channels.ts'
import type { AdTotals, Attachment, TranscriptLine } from '../types.ts'

export interface OAuthAccount {
  external_id: string
  name: string
  handle: string
  avatar_url: string | null
  followers: number
}

export interface PublishResult {
  ok: boolean
  external_id?: string
  error?: string
  retryable?: boolean
}

export interface ChannelAdapter {
  type: ChannelType
  /** Returns the accounts/pages the user can pick after OAuth. */
  listAccounts(authCode: string): Promise<OAuthAccount[]>
  publish(input: { accountId: string; token: string; body: string; mediaUrls: string[]; postType: string }): Promise<PublishResult>
  sendMessage(input: { accountId: string; token: string; to: string; body: string; attachments?: Attachment[]; template?: string }): Promise<{ ok: boolean; external_id?: string; error?: string }>
  replyToComment(input: { accountId: string; token: string; commentId: string; body: string }): Promise<{ ok: boolean; error?: string }>
  moderateComment(input: { accountId: string; token: string; commentId: string; action: 'hide' | 'delete' | 'like' }): Promise<{ ok: boolean }>
}

export interface LlmMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface LlmContext {
  knowledge: { title: string; content: string; similarity: number }[]
  agentName: string
  tone: number
}

export interface LlmAdapter {
  complete(input: { system: string; messages: LlmMessage[]; maxTokens?: number; context?: LlmContext }): Promise<{ text: string; confidence: number }>
}

export interface EmbeddingAdapter {
  /** `kind` lets real providers tune the vector for a search query vs a stored knowledge document. */
  embed(text: string, kind?: 'query' | 'document'): Promise<number[]>
  /** Optional: many texts in one provider request (used by retrain to stay within rate limits). */
  embedBatch?(texts: string[], kind?: 'query' | 'document'): Promise<number[][]>
}

export interface AdsAdapter {
  platform: AdPlatform
  listAccounts(authCode: string): Promise<{ external_id: string; name: string; currency: string }[]>
  fetchDailyMetrics(input: { accountId: string; campaignExternalId: string; date: string; dailyBudget: number }): Promise<AdTotals>
  setCampaignStatus(input: { campaignExternalId: string; status: 'active' | 'paused' }): Promise<{ ok: boolean }>
  setBudget(input: { campaignExternalId: string; dailyBudget: number }): Promise<{ ok: boolean }>
  createCampaign(input: { name: string; objective: string; dailyBudget: number }): Promise<{ external_id: string; status: 'in_review' | 'active' }>
}

export interface TelephonyAdapter {
  searchNumbers(input: { country: string; areaCode?: string; type: 'local' | 'mobile' | 'toll_free' }): Promise<{ number: string; friendly_name: string; monthly_cost: number }[]>
  purchaseNumber(number: string): Promise<{ ok: boolean; sid: string }>
  placeCall(input: { from: string; to: string; voiceAgentId?: string }): Promise<{ call_sid: string }>
  sendSms(input: { from: string; to: string; body: string }): Promise<{ ok: boolean }>
  /** Summarises a finished call (real impl uses provider transcription + LLM). */
  analyseCall(input: { transcript: TranscriptLine[] }): Promise<{ summary: string; sentiment: 'positive' | 'neutral' | 'negative' }>
}

export interface Adapters {
  channel(type: ChannelType): ChannelAdapter
  ads(platform: AdPlatform): AdsAdapter
  llm: LlmAdapter
  embeddings: EmbeddingAdapter
  telephony: TelephonyAdapter
}
