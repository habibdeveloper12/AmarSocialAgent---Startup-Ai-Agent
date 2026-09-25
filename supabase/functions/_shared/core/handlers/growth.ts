// Ads sync + alerts, ad lead intake, and voice call processing.

import { CALL_SCRIPTS, type Industry } from '../content.ts'
import { f, nowIso } from '../db.ts'
import type { Call, Contact, LeadForm, TranscriptLine } from '../types.ts'
import type { HandlerContext } from './context.ts'
import { resolveContact } from './inbound.ts'

export async function syncAdMetrics(ctx: HandlerContext, workspaceId: string, date = ctx.now().toISOString().slice(0, 10)) {
  const { db, adapters } = ctx
  const campaigns = await db.list('ad_campaigns', { filters: [f.eq('workspace_id', workspaceId), f.eq('status', 'active')] })
  let synced = 0
  for (const c of campaigns) {
    const account = await db.get('ad_accounts', c.ad_account_id)
    if (!account || account.status !== 'connected') continue
    const m = await adapters.ads(c.platform).fetchDailyMetrics({ accountId: account.external_id, campaignExternalId: c.id, date, dailyBudget: c.daily_budget })
    const [existing] = await db.list('ad_metrics_daily', { filters: [f.eq('campaign_id', c.id), f.eq('date', date)], limit: 1 })
    if (existing) await db.update('ad_metrics_daily', existing.id, m)
    else await db.insert('ad_metrics_daily', { workspace_id: workspaceId, campaign_id: c.id, date, ...m })
    synced++
    await evaluateAdAlerts(ctx, workspaceId, c.id, account.cpl_target, m)
  }
  return { synced, date }
}

async function evaluateAdAlerts(ctx: HandlerContext, workspaceId: string, campaignId: string, cplTarget: number, today: { spend: number; leads: number }) {
  const { db } = ctx
  const history = await db.list('ad_metrics_daily', { filters: [f.eq('campaign_id', campaignId)], order: [{ column: 'date', ascending: false }], limit: 8 })
  const prev = history.slice(1)
  const avgSpend = prev.length ? prev.reduce((s, r) => s + r.spend, 0) / prev.length : today.spend
  const campaign = await db.get('ad_campaigns', campaignId)
  const alerts: { type: 'spend_spike' | 'cpl_above_target'; severity: 'warning' | 'critical'; message: string }[] = []
  if (today.spend > avgSpend * 1.5) alerts.push({ type: 'spend_spike', severity: 'warning', message: `Spend on “${campaign?.name}” is ${Math.round((today.spend / avgSpend - 1) * 100)}% above its 7-day average.` })
  const cpl = today.leads ? today.spend / today.leads : Infinity
  if (cpl > cplTarget * 1.25) alerts.push({ type: 'cpl_above_target', severity: cpl > cplTarget * 2 ? 'critical' : 'warning', message: `CPL on “${campaign?.name}” is ${Number.isFinite(cpl) ? `$${cpl.toFixed(2)}` : 'undefined (no leads)'} against a $${cplTarget} target.` })
  for (const a of alerts) {
    await db.insert('ad_alerts', { workspace_id: workspaceId, campaign_id: campaignId, type: a.type, severity: a.severity, message: a.message, resolved: false })
  }
}

export async function setCampaignStatus(ctx: HandlerContext, campaignId: string, status: 'active' | 'paused') {
  const c = await ctx.db.get('ad_campaigns', campaignId)
  if (!c) throw new Error('Campaign not found')
  await ctx.adapters.ads(c.platform).setCampaignStatus({ campaignExternalId: c.id, status })
  return ctx.db.update('ad_campaigns', campaignId, { status })
}

export async function setCampaignBudget(ctx: HandlerContext, campaignId: string, dailyBudget: number) {
  const c = await ctx.db.get('ad_campaigns', campaignId)
  if (!c) throw new Error('Campaign not found')
  await ctx.adapters.ads(c.platform).setBudget({ campaignExternalId: c.id, dailyBudget })
  return ctx.db.update('ad_campaigns', campaignId, { daily_budget: dailyBudget })
}

/** A new lead arrives from an ad lead form: contact → inbox → AI → speed-to-lead call. */
export async function ingestAdLead(ctx: HandlerContext, form: LeadForm, data: Record<string, string>) {
  const { db } = ctx
  const channels = await db.list('channels', { filters: [f.eq('workspace_id', form.workspace_id)] })
  const channel = channels.find((c) => (form.platform === 'meta' ? c.type === 'facebook' : c.type === 'live_chat')) ?? channels[0]
  if (!channel) throw new Error('No channel available to route the lead')
  const contact = await resolveContact(ctx, channel, {
    external_id: `lead:${data.email ?? data.phone}`,
    name: data.full_name ?? 'New lead',
    handle: data.email ?? '',
    email: data.email ?? null,
    phone: data.phone ?? null,
    source: `${form.platform} lead form: ${form.name}`,
  })
  await db.update('contacts', contact.id, { lead_status: 'new', lead_score: 35, tags: [...new Set([...contact.tags, 'ad-lead'])] })
  const routed = { inbox: false, ai: false, voice_call_id: null as string | null }
  if (form.routing.inbox) {
    const [conv] = await db.insert('conversations', {
      workspace_id: form.workspace_id, contact_id: contact.id, channel_id: channel.id, channel_type: channel.type, status: 'open',
      handled_by: form.routing.ai_agent_id ? 'bot' : 'human', needs_human: !form.routing.ai_agent_id, assignee_id: null, ai_agent_id: form.routing.ai_agent_id,
      unread_count: 1, last_message_at: nowIso(), last_message_preview: `New lead from “${form.name}”`, last_inbound_at: nowIso(),
      tags: ['ad-lead'], snoozed_until: null, priority: 'high', subject: `Lead: ${form.name}`,
    })
    const summary = Object.entries(data).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join('\n')
    await db.insert('messages', { workspace_id: form.workspace_id, conversation_id: conv.id, direction: 'inbound', sender_type: 'system', sender_id: null, kind: 'text', body: `📋 New ${form.platform} lead form submission\n${summary}`, attachments: [], status: 'delivered', meta: {} })
    routed.inbox = true
    if (form.routing.ai_agent_id) {
      const agent = await db.get('ai_agents', form.routing.ai_agent_id)
      if (agent) {
        await db.insert('messages', { workspace_id: form.workspace_id, conversation_id: conv.id, direction: 'outbound', sender_type: 'ai', sender_id: agent.id, kind: 'text', body: `Hi ${contact.name.split(' ')[0]}, thanks for your enquiry! ${agent.greeting}`, attachments: [], status: 'sent', meta: {} })
        routed.ai = true
      }
    }
  }
  if (form.routing.speed_to_lead && form.routing.voice_agent_id && contact.phone) {
    const call = await simulateCall(ctx, form.workspace_id, { contact, voiceAgentId: form.routing.voice_agent_id, useCase: 'speed_to_lead' })
    routed.voice_call_id = call.id
  }
  const [submission] = await db.insert('lead_submissions', { workspace_id: form.workspace_id, lead_form_id: form.id, contact_id: contact.id, data, routed })
  await db.update('lead_forms', form.id, { leads_count: form.leads_count + 1 })
  await db.insert('notifications', { workspace_id: form.workspace_id, user_id: null, type: 'lead', title: `New ad lead: ${contact.name}`, body: form.name, link: `/contacts/${contact.id}`, read: false })
  return { submission, contact, routed }
}

/** Creates a finished AI call with transcript, summary and outcome using the telephony adapter. */
export async function simulateCall(
  ctx: HandlerContext,
  workspaceId: string,
  opts: { contact?: Contact; voiceAgentId?: string; useCase?: Call['use_case']; industry?: Industry } = {},
): Promise<Call> {
  const { db, adapters } = ctx
  const ws = await db.get('workspaces', workspaceId)
  const industry: Industry = opts.industry ?? (ws?.industry?.toLowerCase().includes('solar') ? 'solar' : 'dental')
  const agents = await db.list('voice_agents', { filters: [f.eq('workspace_id', workspaceId)] })
  const agent = agents.find((a) => a.id === opts.voiceAgentId) ?? agents[0]
  const [number] = await db.list('phone_numbers', { filters: [f.eq('workspace_id', workspaceId)], limit: 1 })
  let contact = opts.contact
  if (!contact) {
    const contacts = await db.list('contacts', { filters: [f.eq('workspace_id', workspaceId)], limit: 60 })
    contact = contacts[Math.floor(Math.random() * contacts.length)]
  }
  const pool = CALL_SCRIPTS[industry].filter((s) => !opts.useCase || s.use_case === opts.useCase)
  const script = (pool.length ? pool : CALL_SCRIPTS[industry])[Math.floor(Math.random() * (pool.length || CALL_SCRIPTS[industry].length))]
  const firstName = contact?.name.split(' ')[0] ?? 'there'
  let t = 0
  const transcript: TranscriptLine[] = script.lines.map(([speaker, text]) => {
    const line = { speaker, text: text.replace('{name}', firstName), t }
    t += Math.round(text.length / 14) + 2
    return line
  })
  const analysis = await adapters.telephony.analyseCall({ transcript })
  const direction = script.use_case === 'inbound' ? 'inbound' : 'outbound'
  const duration = t + 5
  const [call] = await db.insert('calls', {
    workspace_id: workspaceId,
    contact_id: contact?.id ?? null,
    voice_agent_id: agent?.id ?? null,
    phone_number_id: number?.id ?? null,
    campaign_id: null,
    direction,
    status: script.outcome === 'voicemail' ? 'voicemail' : script.outcome === 'no_answer' ? 'missed' : 'completed',
    outcome: script.outcome,
    handled_by: script.outcome === 'transferred' ? 'human' : 'ai',
    agent_user_id: null,
    use_case: opts.useCase ?? script.use_case,
    from_number: direction === 'inbound' ? (contact?.phone ?? '+61 400 000 000') : (number?.number ?? '+61 2 9000 0000'),
    to_number: direction === 'inbound' ? (number?.number ?? '+61 2 9000 0000') : (contact?.phone ?? '+61 400 000 000'),
    started_at: nowIso(),
    duration_sec: duration,
    cost: Math.round(duration * 0.0025 * 100) / 100,
    recording_url: null,
    transcript,
    summary: analysis.summary,
    sentiment: analysis.sentiment,
    notes: null,
  })
  await db.insert('notifications', { workspace_id: workspaceId, user_id: null, type: 'call', title: `${direction === 'inbound' ? 'Inbound' : 'Outbound'} call ${script.outcome === 'booked' ? '— appointment booked' : 'completed'}`, body: `${contact?.name ?? 'Unknown caller'} · ${Math.round(duration / 60)} min`, link: `/voice/calls/${call.id}`, read: false })
  return call
}
