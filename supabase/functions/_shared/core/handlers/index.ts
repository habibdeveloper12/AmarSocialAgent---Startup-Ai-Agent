// Registry of server-side operations. Each Edge Function (supabase/functions/<name>/index.ts)
// serves one entry; demo mode calls the same entries in-browser. One source of logic.

import { CHANNELS, type AdPlatform, type ChannelType } from '../channels.ts'
import { f, nowIso } from '../db.ts'
import type { Attachment, KnowledgeItem, Role } from '../types.ts'
import { aiWrite, generateAiReply, type AiReplyInput } from './ai.ts'
import type { HandlerContext } from './context.ts'
import { setCampaignBudget, setCampaignStatus, simulateCall, syncAdMetrics } from './growth.ts'
import { replyPrivately } from './inbound.ts'
import { moderateComment, publishPost, replyToComment, runScheduler, sendAgentMessage } from './outbound.ts'
import { simulateComment, simulateInboundMessage, simulateIncomingCall, simulateNewAdLead } from './simulate.ts'
import { inviteMember, revokeSession } from './team.ts'

export interface CallerInfo {
  userId: string | null
}

type Handler = (ctx: HandlerContext, body: any, caller: CallerInfo) => Promise<unknown>

/** A workspace with its owner membership, the free Starter plan and a default sales pipeline. */
async function createWorkspace(ctx: HandlerContext, ownerId: string, body: { agencyId: string; name: string; industry: string; timezone: string }) {
  const slug = body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Math.random().toString(36).slice(2, 6)
  const [ws] = await ctx.db.insert('workspaces', {
    agency_id: body.agencyId, name: body.name, slug, industry: body.industry, logo_url: null, brand_colour: '#F57722', timezone: body.timezone, currency: 'AUD', is_agency_hq: false,
    business_hours: { timezone: body.timezone, days: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ day: d, open: d > 0 && d < 6, start: '09:00', end: '17:00' })) },
  })
  await ctx.db.insert('workspace_members', { workspace_id: ws.id, user_id: ownerId, role: 'owner', status: 'active', team_ids: [], last_active_at: nowIso() })
  await ctx.db.insert('subscriptions', { workspace_id: ws.id, plan: 'starter', status: 'active', interval: 'month', seats: 1, current_period_end: new Date(ctx.now().getTime() + 30 * 864e5).toISOString(), stripe_customer_id: null })
  await ctx.db.insert('pipelines', { workspace_id: ws.id, name: 'Sales pipeline', stages: ['New lead', 'Contacted', 'Proposal', 'Won'].map((s, i) => ({ id: `s${i + 1}`, name: s, colour: ['#67ADED', '#FF9D2A', '#F57722', '#2F9E6B'][i], probability: [0.1, 0.3, 0.6, 1][i] })) })
  return ws
}

async function embedAndStore(ctx: HandlerContext, item: Partial<KnowledgeItem>) {
  const embedding = await ctx.adapters.embeddings.embed(`${item.title}\n${item.content}`, 'document')
  return { ...item, embedding, status: 'ready' as const, tokens: Math.ceil((item.content ?? '').length / 4) }
}

export const HANDLERS: Record<string, Handler> = {
  simulate: async (ctx, body: { kind: 'message' | 'comment' | 'call' | 'lead'; workspaceId: string; channelId?: string; text?: string }) => {
    switch (body.kind) {
      case 'message': return simulateInboundMessage(ctx, body.workspaceId, body)
      case 'comment': return simulateComment(ctx, body.workspaceId, body)
      case 'call': return simulateIncomingCall(ctx, body.workspaceId)
      case 'lead': return simulateNewAdLead(ctx, body.workspaceId)
    }
  },

  'ai-reply': (ctx, body: AiReplyInput) => generateAiReply(ctx, body),
  'ai-write': (ctx, body: { mode: string; text: string; conversationId?: string }) => aiWrite(ctx, body),

  'send-message': (ctx, body: { conversationId: string; body: string; attachments?: Attachment[]; template?: string; note?: boolean }, caller) =>
    sendAgentMessage(ctx, { ...body, senderId: caller.userId }),

  'comment-action': async (ctx, body: { commentId: string; action: 'reply' | 'hide' | 'unhide' | 'delete' | 'like' | 'unlike' | 'dm'; text?: string }) => {
    if (body.action === 'reply') return replyToComment(ctx, { commentId: body.commentId, body: body.text ?? '' })
    if (body.action === 'dm') return replyPrivately(ctx, body.commentId, body.text ?? '')
    return moderateComment(ctx, { commentId: body.commentId, action: body.action })
  },

  'publish-post': (ctx, body: { postId: string }) => publishPost(ctx, body.postId),
  'post-scheduler': (ctx, body: { workspaceId?: string }) => runScheduler(ctx, body.workspaceId),

  'ads-sync': (ctx, body: { workspaceId: string }) => syncAdMetrics(ctx, body.workspaceId),
  'ads-action': async (ctx, body: { campaignId: string; action: 'pause' | 'resume' | 'budget'; budget?: number }) => {
    if (body.action === 'budget') return setCampaignBudget(ctx, body.campaignId, body.budget ?? 0)
    return setCampaignStatus(ctx, body.campaignId, body.action === 'pause' ? 'paused' : 'active')
  },
  'ads-create': async (ctx, body: { workspaceId: string; campaign: any }) => {
    const account = await ctx.db.get('ad_accounts', body.campaign.ad_account_id)
    if (!account) throw new Error('Ad account not found')
    const res = await ctx.adapters.ads(account.platform).createCampaign({ name: body.campaign.name, objective: body.campaign.objective, dailyBudget: body.campaign.daily_budget })
    const [campaign] = await ctx.db.insert('ad_campaigns', { ...body.campaign, workspace_id: body.workspaceId, platform: account.platform, status: res.status })
    return campaign
  },
  'ads-connect': async (ctx, body: { step: 'accounts' | 'connect'; platform: AdPlatform; workspaceId: string; account?: { external_id: string; name: string; currency: string } }) => {
    const adapter = ctx.adapters.ads(body.platform)
    if (body.step === 'accounts') return adapter.listAccounts('mock-code')
    const [row] = await ctx.db.insert('ad_accounts', { workspace_id: body.workspaceId, platform: body.platform, name: body.account!.name, external_id: body.account!.external_id, currency: body.account!.currency, status: 'connected', connected_at: nowIso(), cpl_target: 40 })
    return row
  },

  'oauth-connect': async (ctx, body: { step: 'accounts' | 'connect'; channelType: ChannelType; workspaceId: string; channelId?: string; account?: { external_id: string; name: string; handle: string; followers: number } }) => {
    const adapter = ctx.adapters.channel(body.channelType)
    if (body.step === 'accounts') return adapter.listAccounts('mock-code')
    const a = body.account!
    const expires = new Date(ctx.now().getTime() + 60 * 864e5).toISOString()
    const patch = { name: a.name, handle: a.handle, external_id: a.external_id, followers: a.followers, status: 'connected' as const, token_expires_at: expires, error_message: null, connected_at: nowIso(), last_synced_at: nowIso() }
    // The access token itself is encrypted and stored by the Edge Function wrapper, never returned.
    if (body.channelId) return ctx.db.update('channels', body.channelId, patch)
    const [row] = await ctx.db.insert('channels', {
      workspace_id: body.workspaceId, type: body.channelType, avatar_url: null, ...patch,
      settings: { signature: '', working_hours: 'workspace', ai_agent_id: null, auto_assign: true },
    })
    await ctx.db.insert('audit_logs', { workspace_id: body.workspaceId, actor_id: null, actor_name: 'System', action: 'channel.connected', target: `${CHANNELS[body.channelType].shortLabel}: ${a.name}`, meta: {}, ip: null })
    return row
  },

  voice: async (ctx, body: { action: 'search-numbers' | 'buy-number' | 'dial' | 'simulate-call' | 'send-sms'; workspaceId: string; [k: string]: any }) => {
    const t = ctx.adapters.telephony
    switch (body.action) {
      case 'search-numbers': return t.searchNumbers({ country: body.country ?? 'AU', areaCode: body.areaCode, type: body.type ?? 'local' })
      case 'buy-number': {
        await t.purchaseNumber(body.number)
        const [row] = await ctx.db.insert('phone_numbers', {
          workspace_id: body.workspaceId, number: body.number, friendly_name: body.friendly_name ?? 'New number', country: 'AU', type: body.type ?? 'local',
          voice_agent_id: body.voice_agent_id ?? null, routing: 'ai', route_target_id: null, business_hours_only: false, after_hours: 'ai',
          monthly_cost: body.monthly_cost ?? 8, status: 'active', capabilities: { voice: true, sms: true },
        })
        return row
      }
      case 'dial': return t.placeCall({ from: body.from, to: body.to })
      case 'send-sms': return t.sendSms({ from: body.from, to: body.to, body: body.body })
      case 'simulate-call': return simulateCall(ctx, body.workspaceId, { voiceAgentId: body.voiceAgentId, useCase: body.useCase })
    }
  },

  knowledge: async (ctx, body: { action: 'add' | 'retrain' | 'correct'; agentId: string; workspaceId: string; item?: Partial<KnowledgeItem>; question?: string; answer?: string; logId?: string }) => {
    if (body.action === 'add' && body.item) {
      const [row] = await ctx.db.insert('knowledge_items', await embedAndStore(ctx, { ...body.item, workspace_id: body.workspaceId, agent_id: body.agentId }))
      return row
    }
    if (body.action === 'correct') {
      const [row] = await ctx.db.insert('knowledge_items', await embedAndStore(ctx, { workspace_id: body.workspaceId, agent_id: body.agentId, type: 'correction', title: body.question ?? 'Correction', content: body.answer ?? '', source_url: null }))
      if (body.logId) await ctx.db.update('ai_logs', body.logId, { corrected: true })
      return row
    }
    const items = await ctx.db.list('knowledge_items', { filters: [f.eq('agent_id', body.agentId)] })
    const { embeddings } = ctx.adapters
    // One batched provider request (unchanged items come from the embedding cache) instead of one per item.
    const vectors = embeddings.embedBatch
      ? await embeddings.embedBatch(items.map((it) => `${it.title}\n${it.content}`), 'document')
      : await Promise.all(items.map((it) => embeddings.embed(`${it.title}\n${it.content}`, 'document')))
    for (const [i, it] of items.entries()) {
      await ctx.db.update('knowledge_items', it.id, { embedding: vectors[i], status: 'ready', tokens: Math.ceil(it.content.length / 4) })
    }
    await ctx.db.update('ai_agents', body.agentId, { last_trained_at: nowIso() })
    return { retrained: items.length }
  },

  'workspace-create': async (ctx, body: { agencyId: string; name: string; industry: string; timezone: string }, caller) => {
    const agency = await ctx.db.get('agencies', body.agencyId)
    if (!agency || agency.owner_id !== caller.userId) throw new Error('Only the agency owner can add client workspaces')
    return createWorkspace(ctx, caller.userId!, { ...body, agencyId: agency.id })
  },

  // Self-serve sign-up: a new account with no workspace creates its own agency + first workspace (free Starter plan).
  onboard: async (ctx, body: { businessName: string; industry: string; timezone: string }, caller) => {
    if (!caller.userId) throw new Error('Sign in first')
    const name = (body.businessName ?? '').trim()
    if (name.length < 2) throw new Error('Enter your business name')
    const [owned] = await ctx.db.list('agencies', { filters: [f.eq('owner_id', caller.userId)], limit: 1 })
    if (owned) throw new Error('This account already has a business set up')
    const [agency] = await ctx.db.insert('agencies', {
      name, owner_id: caller.userId,
      white_label: { enabled: false, logo_url: null, primary_colour: '#F57722', custom_domain: null, app_name: null, hide_powered_by: false },
    })
    return createWorkspace(ctx, caller.userId, { agencyId: agency.id, name, industry: body.industry || 'Other', timezone: body.timezone || 'Australia/Sydney' })
  },

  team: async (ctx, body: { action: 'invite' | 'revoke-session'; workspaceId: string; email?: string; role?: Role; fullName?: string; sessionId?: string }, caller) => {
    if (body.action === 'invite') return inviteMember(ctx, caller, { workspaceId: body.workspaceId, email: body.email ?? '', role: body.role ?? 'agent', fullName: body.fullName })
    return revokeSession(ctx, caller, { workspaceId: body.workspaceId, sessionId: body.sessionId ?? '' })
  },

  billing: async (_ctx, body: { action: 'checkout' | 'portal'; plan?: string; interval?: 'month' | 'year' }) => {
    // Mocked Stripe: a real implementation creates a Checkout Session (price = plan × interval) / Billing Portal session.
    const interval = body.interval === 'year' ? 'year' : 'month'
    return { url: body.action === 'checkout' ? `/billing?checkout=success&plan=${encodeURIComponent(body.plan ?? '')}&interval=${interval}` : '/billing?portal=1' }
  },
}

export type HandlerName = keyof typeof HANDLERS
