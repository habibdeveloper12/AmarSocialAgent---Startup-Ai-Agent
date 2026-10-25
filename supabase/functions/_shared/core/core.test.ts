import { describe, expect, it } from 'vitest'
import { CHANNELS, CHANNEL_TYPES, channelSupports, messagingWindowState, unsupportedReason } from './channels.ts'
import { cosine, mockEmbed } from './embedding.ts'
import { evaluateHandoff } from './handoff.ts'
import { walkFlow } from './handlers/flow.ts'
import { normaliseWebhook } from './handlers/normalise.ts'
import { classifySentiment } from './sentiment.ts'
import { WORKSPACE_IDS, generateSeed } from './seed.ts'
import type { BusinessHours, HandoffRules } from './types.ts'

const hours: BusinessHours = { days: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, open: day > 0 && day < 6, start: '09:00', end: '17:00' })) }
const rules: HandoffRules = {
  confidence_threshold: 0.55, keywords: ['refund'], on_request: true, business_hours: 'never', lead_score_threshold: 80,
  route_to: { type: 'team', id: null }, holding_message: 'Hold on',
}

describe('channel registry', () => {
  it('defines all 14 channels with a full capability map', () => {
    expect(CHANNEL_TYPES).toHaveLength(14)
    for (const t of CHANNEL_TYPES) expect(Object.keys(CHANNELS[t].capabilities)).toHaveLength(6)
  })
  it('explains unsupported capabilities', () => {
    expect(channelSupports('whatsapp', 'can_post')).toBe(false)
    expect(unsupportedReason('whatsapp', 'can_post')).toMatch(/feed/i)
    expect(channelSupports('facebook', 'can_manage_ads')).toBe(true)
  })
  it('enforces the 24-hour messaging window for WhatsApp', () => {
    const now = new Date('2026-09-25T12:00:00Z')
    expect(messagingWindowState('whatsapp', '2026-09-25T02:00:00Z', now).open).toBe(true)
    expect(messagingWindowState('whatsapp', '2026-09-24T02:00:00Z', now).open).toBe(false)
    expect(messagingWindowState('telegram', null, now).open).toBe(true)
  })
})

describe('handoff rules', () => {
  const base = { confidence: 0.9, leadScore: 10, now: new Date('2026-09-23T03:00:00Z'), businessHours: hours, timezone: 'Australia/Sydney' }
  it('hands off when the contact asks for a person', () => {
    expect(evaluateHandoff(rules, { ...base, message: 'Can I talk to a real person please' }).rule).toBe('human_request')
  })
  it('hands off on keywords, low confidence and lead score', () => {
    expect(evaluateHandoff(rules, { ...base, message: 'I want a refund' }).rule).toBe('keyword')
    expect(evaluateHandoff(rules, { ...base, message: 'hmm', confidence: 0.3 }).rule).toBe('confidence')
    expect(evaluateHandoff(rules, { ...base, message: 'ok', leadScore: 90 }).rule).toBe('lead_score')
  })
  it('respects business-hours routing', () => {
    // 03:00 UTC Wednesday = 13:00 Sydney (open)
    expect(evaluateHandoff({ ...rules, business_hours: 'inside' }, { ...base, message: 'hi' }).handoff).toBe(true)
    expect(evaluateHandoff({ ...rules, business_hours: 'outside' }, { ...base, message: 'hi' }).handoff).toBe(false)
  })
  it('lets the AI answer confident, ordinary questions', () => {
    expect(evaluateHandoff(rules, { ...base, message: 'What are your opening hours?' }).handoff).toBe(false)
  })
})

describe('flow walker', () => {
  const seed = generateSeed(new Date('2026-09-25T00:00:00Z'))
  const flow = seed.ai_flows[0]
  it('routes emergencies to a human', () => {
    const r = walkFlow(flow.nodes, flow.edges, null, 'I have a terrible toothache')
    expect(r.handoff).not.toBeNull()
    expect(r.tags).toContain('emergency')
  })
  it('asks a question when the contact wants to book, then records the answer', () => {
    const first = walkFlow(flow.nodes, flow.edges, null, 'Can I book an appointment?')
    expect(first.restingNodeId).toBe('ptype')
    const second = walkFlow(flow.nodes, flow.edges, first.restingNodeId, 'New patient')
    expect(second.properties.patient_type).toBe('New patient')
  })
  it('falls through to the AI answer for general questions', () => {
    expect(walkFlow(flow.nodes, flow.edges, null, 'Do you accept Bupa?').needsAiAnswer).toBe(true)
  })
})

describe('mock embeddings', () => {
  it('rank related text higher', () => {
    const q = mockEmbed('how much is teeth whitening')
    const whitening = mockEmbed('Teeth whitening. In-chair Zoom whitening costs $690.')
    const parking = mockEmbed('Parking. There is 2-hour street parking on Crown Street.')
    expect(cosine(q, whitening)).toBeGreaterThan(cosine(q, parking))
  })
})

describe('webhook normalisation', () => {
  it('normalises WhatsApp Cloud API messages', () => {
    const [e] = normaliseWebhook('whatsapp', {
      entry: [{ changes: [{ value: { metadata: { phone_number_id: 'pn1' }, contacts: [{ profile: { name: 'Mia' } }], messages: [{ from: '61400111222', timestamp: '1758800000', text: { body: 'Hi!' } }] } }] }],
    })
    expect(e).toMatchObject({ kind: 'message', account_external_id: 'pn1', sender_name: 'Mia', text: 'Hi!', sender_phone: '+61400111222' })
  })
  it('normalises Meta comments', () => {
    const [e] = normaliseWebhook('facebook', { entry: [{ id: 'page1', changes: [{ field: 'feed', value: { item: 'comment', comment_id: 'c1', from: { id: 'u1', name: 'Leo' }, message: 'Love it' } }] }] })
    expect(e).toMatchObject({ kind: 'comment', author_name: 'Leo', text: 'Love it' })
  })
})

describe('sentiment classifier', () => {
  it('tags leads, negatives and questions', () => {
    expect(classifySentiment('How much for Invisalign? DM me')).toBe('lead')
    expect(classifySentiment('Waited 45 minutes, not good enough')).toBe('negative')
    expect(classifySentiment('What time do you close on Thursdays?')).toBe('question')
    expect(classifySentiment('Love my new smile ❤️')).toBe('positive')
  })
})

describe('seed data', () => {
  const d = generateSeed(new Date('2026-09-25T00:00:00Z'))
  const ws = (rows: { workspace_id?: string }[]) => rows.filter((r) => r.workspace_id === WORKSPACE_IDS.dental)
  it('matches the demo spec for the primary workspace', () => {
    expect(ws(d.channels).filter((c) => c.status === 'connected' || c.status === 'expiring')).toHaveLength(8)
    expect(ws(d.contacts).length).toBeGreaterThanOrEqual(60)
    expect(ws(d.conversations)).toHaveLength(80)
    expect(ws(d.posts)).toHaveLength(30)
    expect(ws(d.comments).filter((c: any) => !c.parent_id)).toHaveLength(150)
    expect(ws(d.ai_agents)).toHaveLength(2)
    expect(ws(d.calls)).toHaveLength(25)
    expect(ws(d.ad_accounts)).toHaveLength(3)
    expect(ws(d.ad_campaigns)).toHaveLength(12)
    expect(new Set(ws(d.ad_metrics_daily).map((m: any) => m.date)).size).toBe(30)
  })
  it('is deterministic', () => {
    const again = generateSeed(new Date('2026-09-25T00:00:00Z'))
    expect(again.contacts.map((c) => c.id)).toEqual(d.contacts.map((c) => c.id))
  })
  it('keeps every tenant row inside a seeded workspace', () => {
    const ids = new Set(d.workspaces.map((w) => w.id))
    for (const [table, rows] of Object.entries(d)) {
      for (const r of rows as any[]) if ('workspace_id' in r) expect(ids.has(r.workspace_id), table).toBe(true)
    }
  })
})
