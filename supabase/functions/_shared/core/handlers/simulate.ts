// "Simulate …" buttons: build a realistic raw platform payload, then run it through the exact same
// normalise → ingest pipeline a real webhook would use.

import { channelSupports, type ChannelType } from '../channels.ts'
import { COMMENTS, FIRST_NAMES, GENERIC_INBOUND, LAST_NAMES, POST_CAPTIONS, SCRIPTS, type Industry } from '../content.ts'
import { f } from '../db.ts'
import type { Channel } from '../types.ts'
import type { HandlerContext } from './context.ts'
import { ingestAdLead, simulateCall } from './growth.ts'
import { ingestComment, ingestMessage } from './inbound.ts'
import { normaliseWebhook } from './normalise.ts'

const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]

async function industryOf(ctx: HandlerContext, workspaceId: string): Promise<Industry> {
  const ws = await ctx.db.get('workspaces', workspaceId)
  return ws?.industry?.toLowerCase().includes('solar') ? 'solar' : 'dental'
}

function rawPayload(type: ChannelType, channel: Channel, sender: { id: string; name: string; phone: string; email: string }, text: string, kind: 'message' | 'comment', postTitle = 'Post') {
  const ts = Date.now()
  if (kind === 'comment') {
    if (type === 'facebook' || type === 'instagram') {
      return { entry: [{ id: channel.external_id, changes: [{ field: type === 'facebook' ? 'feed' : 'comments', value: { item: 'comment', comment_id: `c_${ts}`, post_id: `p_${ts}`, post_title: postTitle, from: { id: sender.id, name: sender.name }, message: text } }] }] }
    }
    return { kind: 'comment', id: `c_${ts}`, account_id: channel.external_id, post_title: postTitle, author_id: sender.id, author_name: sender.name, text }
  }
  switch (type) {
    case 'facebook':
    case 'instagram':
      return { entry: [{ id: channel.external_id, messaging: [{ sender: { id: sender.id, name: sender.name }, timestamp: ts, message: { mid: `m_${ts}`, text } }] }] }
    case 'whatsapp':
      return { entry: [{ id: 'waba', changes: [{ value: { metadata: { phone_number_id: channel.external_id }, contacts: [{ profile: { name: sender.name } }], messages: [{ from: sender.phone.replace(/\D/g, ''), timestamp: String(Math.floor(ts / 1000)), text: { body: text } }] } }] }] }
    case 'telegram':
      return { bot_id: channel.external_id, message: { date: Math.floor(ts / 1000), text, from: { id: sender.id, first_name: sender.name.split(' ')[0], last_name: sender.name.split(' ')[1], username: sender.name.toLowerCase().replace(/\W/g, '') } } }
    case 'sms':
      return { To: channel.external_id, From: sender.phone, Body: text }
    case 'email':
      return { to: channel.external_id, from_email: sender.email, from_name: sender.name, text }
    default:
      return { account_id: channel.external_id, sender_id: sender.id, sender_name: sender.name, text, email: type === 'live_chat' ? sender.email : null }
  }
}

function randomSender() {
  const first = pick(FIRST_NAMES)
  const last = pick(LAST_NAMES)
  const n = Math.floor(Math.random() * 1e8)
  return {
    id: `sim_${n}`,
    name: `${first} ${last}`,
    phone: `+61 4${String(n).padStart(8, '0').slice(0, 2)} ${String(n).slice(2, 5).padEnd(3, '0')} ${String(n).slice(5, 8).padEnd(3, '0')}`,
    email: `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, '') + '@example.com.au',
  }
}

export async function simulateInboundMessage(ctx: HandlerContext, workspaceId: string, opts: { channelId?: string; text?: string } = {}) {
  const channels = (await ctx.db.list('channels', { filters: [f.eq('workspace_id', workspaceId), f.eq('status', 'connected')] })).filter((c) => channelSupports(c.type, 'can_read_dms'))
  const channel = channels.find((c) => c.id === opts.channelId) ?? pick(channels)
  if (!channel) throw new Error('Connect a messaging channel first')
  const industry = await industryOf(ctx, workspaceId)
  const text = opts.text ?? (Math.random() < 0.5 ? pick(SCRIPTS[industry]).lines[0].text : pick(GENERIC_INBOUND[industry]))
  const payload = rawPayload(channel.type, channel, randomSender(), text, 'message')
  const [event] = normaliseWebhook(channel.type, payload)
  if (event.kind !== 'message') throw new Error('Unexpected event')
  return ingestMessage(ctx, channel, event)
}

export async function simulateComment(ctx: HandlerContext, workspaceId: string, opts: { channelId?: string } = {}) {
  const channels = (await ctx.db.list('channels', { filters: [f.eq('workspace_id', workspaceId), f.eq('status', 'connected')] })).filter((c) => channelSupports(c.type, 'can_read_comments'))
  const channel = channels.find((c) => c.id === opts.channelId) ?? pick(channels)
  if (!channel) throw new Error('Connect a channel that supports comments first')
  const industry = await industryOf(ctx, workspaceId)
  const sentiment = pick(['positive', 'positive', 'question', 'lead', 'negative', 'neutral'] as const)
  const text = pick(COMMENTS[industry][sentiment])
  const postTitle = pick(POST_CAPTIONS[industry]).slice(0, 60)
  const payload = rawPayload(channel.type, channel, randomSender(), text, 'comment', postTitle)
  const [event] = normaliseWebhook(channel.type, payload)
  if (event.kind !== 'comment') throw new Error('Unexpected event')
  return ingestComment(ctx, channel, event)
}

export async function simulateNewAdLead(ctx: HandlerContext, workspaceId: string, opts: { formId?: string } = {}) {
  const forms = await ctx.db.list('lead_forms', { filters: [f.eq('workspace_id', workspaceId)] })
  const form = forms.find((x) => x.id === opts.formId) ?? pick(forms)
  if (!form) throw new Error('Create a lead form first')
  const s = randomSender()
  const industry = await industryOf(ctx, workspaceId)
  const data: Record<string, string> = {
    full_name: s.name,
    email: s.email,
    phone: s.phone,
    ...(industry === 'dental'
      ? { treatment_interest: pick(['Invisalign', 'Teeth whitening', 'Veneers', 'Implants']), preferred_time: pick(['Weekday mornings', 'Weekday evenings', 'Saturday']) }
      : { quarterly_bill: pick(['$300–$500', '$500–$800', '$800+']), property_type: pick(['House', 'Townhouse', 'Commercial']) }),
  }
  return ingestAdLead(ctx, form, data)
}

export async function simulateIncomingCall(ctx: HandlerContext, workspaceId: string) {
  return simulateCall(ctx, workspaceId, {})
}
