// Deterministic demo dataset: one agency, two client workspaces, a full team and months of activity.
// Used by scripts/generate-seed.ts (→ supabase/seed.sql) and by the in-browser demo store.

import type { ChannelType } from './channels.ts'
import {
  AD_CAMPAIGNS, AD_HEADLINES, CALL_SCRIPTS, COMMENTS, COMPANIES, FIRST_NAMES, GENERIC_INBOUND, INDUSTRY_CITIES, KNOWLEDGE,
  LAST_NAMES, MEDIA_LIBRARY, POST_CAPTIONS, SCRIPTS, avatarColour, placeholderImage, type Industry,
} from './content.ts'
import { mockEmbed } from './embedding.ts'
import { Rng } from './prng.ts'
import type {
  Ad, AdAccount, AdAlert, AdCampaign, AdMetricDaily, AdSet, Agency, AiAgent, AiFlow, AiLog, ApiKey, AuditLog, BusinessHours, Call,
  CallCampaign, Channel, Comment, CommentRule, Contact, ContactIdentity, ContactProperty, Conversation, Deal,
  FlowEdge, FlowNode, HandoffEvent, Integration, Invoice, KnowledgeItem, LeadForm, LeadSubmission, MediaAsset, Message, Note,
  Notification, NotificationPrefs, PhoneNumber, Pipeline, Post, PostTarget, Profile, ReportSchedule, Role, Row, SavedReply,
  Subscription, TableName, Tag, Task, Team, UsageRecord, UserSession, VoiceAgent, VoiceFlow, Webhook, Workspace,
} from './types.ts'

export interface SeedUser {
  id: string
  email: string
  password: string
  full_name: string
}

export type SeedData = { [K in TableName]: Row<K>[] } & { users: SeedUser[] }

export { DEMO_PASSWORD, DEMO_USERS } from './demoUsers.ts'
import { DEMO_PASSWORD, DEMO_USERS } from './demoUsers.ts'

export const WORKSPACE_IDS = {
  dental: '10000000-0000-4000-a000-000000000001',
  solar: '10000000-0000-4000-a000-000000000002',
}
export const AGENCY_ID = '20000000-0000-4000-a000-000000000001'

const standardHours = (tz: string): BusinessHours => ({
  timezone: tz,
  days: [0, 1, 2, 3, 4, 5, 6].map((day) => ({
    day,
    open: day !== 0,
    start: day === 6 ? '08:00' : '08:00',
    end: day === 6 ? '14:00' : day === 4 ? '20:00' : '18:00',
  })),
})

export function generateSeed(base: Date = new Date(), seed = 20260925): SeedData {
  const rng = new Rng(seed)
  const T = base.getTime()
  const ago = (min: number) => new Date(T - min * 60000).toISOString()
  const ahead = (min: number) => new Date(T + min * 60000).toISOString()
  const day = (offset: number) => new Date(T + offset * 864e5).toISOString().slice(0, 10)
  const id = () => rng.uuid()

  const d: SeedData = {
    users: [], blog_posts: [], agencies: [], workspaces: [], profiles: [], workspace_members: [], teams: [], channels: [], contacts: [], contact_identities: [],
    conversations: [], messages: [], posts: [], post_targets: [], media_assets: [], comments: [], comment_rules: [], ai_agents: [], ai_flows: [],
    knowledge_items: [], handoff_events: [], ai_logs: [], voice_agents: [], voice_flows: [], phone_numbers: [], calls: [], call_campaigns: [],
    ad_accounts: [], ad_campaigns: [], ad_sets: [], ads: [], ad_metrics_daily: [], ad_alerts: [], lead_forms: [], lead_submissions: [],
    pipelines: [], deals: [], tasks: [], notes: [], integrations: [], webhooks: [], api_keys: [], notifications: [], notification_prefs: [],
    audit_logs: [], subscriptions: [], usage_records: [], invoices: [], saved_replies: [], tags: [], contact_properties: [], user_sessions: [],
    report_schedules: [], channel_metrics_daily: [],
  }

  // ─── Users, agency, workspaces ────────────────────────────────────────────
  for (const u of DEMO_USERS) {
    d.users.push({ id: u.id, email: u.email, password: DEMO_PASSWORD, full_name: u.name })
    d.profiles.push({ id: u.id, created_at: ago(200 * 1440), full_name: u.name, email: u.email, avatar_url: null, title: u.title, two_factor_enabled: u.role === 'owner' } satisfies Profile)
  }
  const owner = DEMO_USERS[0]
  d.agencies.push({
    id: AGENCY_ID, created_at: ago(400 * 1440), name: 'Brightside Digital Agency', owner_id: owner.id,
    white_label: { enabled: false, logo_url: null, primary_colour: '#F57722', custom_domain: 'app.brightsidedigital.com.au', app_name: 'Brightside Social', hide_powered_by: false },
  } satisfies Agency)

  const workspaces: { ws: Workspace; industry: Industry; scale: number }[] = [
    {
      industry: 'dental', scale: 1,
      ws: { id: WORKSPACE_IDS.dental, created_at: ago(380 * 1440), agency_id: AGENCY_ID, name: 'Harbour Smile Dental', slug: 'harbour-smile', industry: 'Dental clinic', logo_url: null, brand_colour: '#67ADED', timezone: 'Australia/Sydney', currency: 'AUD', business_hours: standardHours('Australia/Sydney'), is_agency_hq: false },
    },
    {
      industry: 'solar', scale: 0.45,
      ws: { id: WORKSPACE_IDS.solar, created_at: ago(300 * 1440), agency_id: AGENCY_ID, name: 'Coastline Solar & Electrical', slug: 'coastline-solar', industry: 'Solar & electrical', logo_url: null, brand_colour: '#FF9D2A', timezone: 'Australia/Brisbane', currency: 'AUD', business_hours: standardHours('Australia/Brisbane'), is_agency_hq: false },
    },
  ]

  const membership: Record<Industry, Role[]> = {
    dental: ['owner', 'admin', 'manager', 'agent', 'agent', 'viewer'],
    solar: ['owner', 'admin', 'manager', 'agent', 'agent', 'viewer'],
  }

  for (const { ws, industry, scale } of workspaces) {
    d.workspaces.push(ws)
    const W = ws.id
    const n = (x: number) => Math.max(1, Math.round(x * scale))
    const cities = INDUSTRY_CITIES[industry]

    // Members & teams
    const memberIds = DEMO_USERS.map((u, i) => {
      const mId = id()
      d.workspace_members.push({ id: mId, workspace_id: W, created_at: ago(300 * 1440), user_id: u.id, role: membership[industry][i], status: 'active', team_ids: [], last_active_at: ago(rng.int(1, 600)) })
      return u.id
    })
    const salesTeam: Team = { id: id(), workspace_id: W, created_at: ago(300 * 1440), name: industry === 'dental' ? 'Reception' : 'Sales', member_ids: [memberIds[2], memberIds[3]], description: 'Front-line conversations and bookings' }
    const supportTeam: Team = { id: id(), workspace_id: W, created_at: ago(300 * 1440), name: industry === 'dental' ? 'Treatment Coordinators' : 'Service & Support', member_ids: [memberIds[1], memberIds[4]], description: 'Complex enquiries and follow-ups' }
    d.teams.push(salesTeam, supportTeam)
    const agentIds = [memberIds[2], memberIds[3], memberIds[4]]

    // Channels
    const channelTypes: { type: ChannelType; status: Channel['status']; name: string; handle: string }[] =
      industry === 'dental'
        ? [
            { type: 'facebook', status: 'connected', name: 'Harbour Smile Dental', handle: '@harboursmiledental' },
            { type: 'instagram', status: 'connected', name: 'harboursmile', handle: '@harboursmile' },
            { type: 'whatsapp', status: 'connected', name: 'Reception WhatsApp', handle: '+61 2 9160 4400' },
            { type: 'live_chat', status: 'connected', name: 'harboursmile.com.au', handle: 'harboursmile.com.au' },
            { type: 'linkedin', status: 'connected', name: 'Harbour Smile Dental Group', handle: 'harbour-smile-dental' },
            { type: 'google_business', status: 'connected', name: 'Harbour Smile — Surry Hills', handle: 'Surry Hills' },
            { type: 'sms', status: 'connected', name: 'Clinic SMS', handle: '+61 2 9160 4401' },
            { type: 'email', status: 'expiring', name: 'hello@harboursmile.com.au', handle: 'hello@harboursmile.com.au' },
            { type: 'tiktok', status: 'error', name: 'harboursmile', handle: '@harboursmile' },
          ]
        : [
            { type: 'facebook', status: 'connected', name: 'Coastline Solar & Electrical', handle: '@coastlinesolar' },
            { type: 'instagram', status: 'connected', name: 'coastlinesolar', handle: '@coastlinesolar' },
            { type: 'whatsapp', status: 'connected', name: 'Sales WhatsApp', handle: '+61 7 3040 2200' },
            { type: 'telegram', status: 'connected', name: 'Coastline Solar Bot', handle: '@coastlinesolarbot' },
            { type: 'youtube', status: 'connected', name: 'Coastline Solar', handle: '@coastlinesolar' },
            { type: 'x', status: 'expiring', name: 'Coastline Solar', handle: '@coastline_solar' },
            { type: 'live_chat', status: 'connected', name: 'coastlinesolar.com.au', handle: 'coastlinesolar.com.au' },
          ]
    const channels: Channel[] = channelTypes.map((c, i) => ({
      id: id(), workspace_id: W, created_at: ago(250 * 1440 - i * 1440), type: c.type, name: c.name, handle: c.handle, avatar_url: null,
      external_id: `${c.type}_${rng.int(100000, 999999)}`, status: c.status,
      token_expires_at: c.status === 'expiring' ? ahead(3 * 1440) : c.status === 'error' ? ago(2 * 1440) : ahead(rng.int(20, 58) * 1440),
      error_message: c.status === 'error' ? 'Access token revoked by TikTok. Reconnect to restore publishing.' : null,
      settings: { signature: industry === 'dental' ? '— The Harbour Smile team 🦷' : '— Coastline Solar ☀️', working_hours: 'workspace', ai_agent_id: null, auto_assign: true },
      followers: ['whatsapp', 'live_chat', 'sms', 'email'].includes(c.type) ? 0 : rng.int(800, 24000),
      connected_at: c.status === 'disconnected' ? null : ago(250 * 1440 - i * 1440),
      last_synced_at: c.status === 'error' ? ago(2 * 1440) : ago(rng.int(1, 30)),
    }))
    d.channels.push(...channels)
    const dmChannels = channels.filter((c) => ['facebook', 'instagram', 'whatsapp', 'live_chat', 'sms', 'email', 'telegram', 'x'].includes(c.type) && c.status !== 'error')
    const commentChannels = channels.filter((c) => ['facebook', 'instagram', 'linkedin', 'youtube', 'google_business', 'x', 'tiktok'].includes(c.type))
    const postChannels = channels.filter((c) => !['whatsapp', 'live_chat', 'sms', 'email'].includes(c.type))

    // Channel metrics (30 days)
    for (const c of postChannels) {
      let followers = c.followers - rng.int(200, 900)
      for (let i = 29; i >= 0; i--) {
        followers += rng.int(0, 45)
        const reach = rng.int(400, 4200)
        d.channel_metrics_daily.push({ id: id(), workspace_id: W, created_at: ago(i * 1440), channel_id: c.id, date: day(-i), followers, reach, impressions: Math.round(reach * rng.float(1.2, 2.2)), engagement: Math.round(reach * rng.float(0.02, 0.09)) })
      }
    }

    // Tags, properties, saved replies
    const tagNames = industry === 'dental' ? ['whitening', 'invisalign', 'emergency', 'new-patient', 'vip', 'health-fund', 'complaint', 'lead', 'kids', 'veneers'] : ['quote', 'battery', 'service', 'commercial', 'ev-charger', 'finance', 'lead', 'vip', 'warranty']
    tagNames.forEach((t, i) => d.tags.push({ id: id(), workspace_id: W, created_at: ago(200 * 1440), name: t, colour: ['#F57722', '#67ADED', '#D9463B', '#2F9E6B', '#8B7AD6', '#FF9D2A', '#E1306C', '#26A5E4', '#393939', '#5f5f5f'][i % 10] } satisfies Tag))
    const props: ContactProperty[] = (industry === 'dental'
      ? [['patient_type', 'Patient type', 'select', ['New', 'Existing']], ['health_fund', 'Health fund', 'text', []], ['treatment_interest', 'Treatment interest', 'select', ['Invisalign', 'Whitening', 'Veneers', 'Implants', 'General']], ['timeline', 'Treatment timeline', 'text', []], ['date_of_birth', 'Date of birth', 'date', []]]
      : [['quarterly_bill', 'Quarterly bill', 'text', []], ['property_type', 'Property type', 'select', ['House', 'Townhouse', 'Commercial']], ['roof_type', 'Roof type', 'select', ['Tin', 'Tile', 'Flat']], ['has_solar', 'Already has solar', 'boolean', []]]
    ).map(([key, label, type, options]) => ({ id: id(), workspace_id: W, created_at: ago(200 * 1440), key: key as string, label: label as string, type: type as ContactProperty['type'], options: options as string[] }))
    d.contact_properties.push(...props)
    const replies: [string, string, string][] = industry === 'dental'
      ? [['Opening hours', '/hours', 'We’re open Mon–Fri 8am–6pm (Thursday until 8pm) and Saturday 8am–2pm.'], ['Book online', '/book', 'You can book online any time here: https://harboursmile.com.au/book 😊'], ['Parking', '/parking', 'There’s 2-hour street parking on Crown St and a Wilson car park 100m away on Foveaux St.'], ['Health funds', '/funds', 'We accept all major health funds with HICAPS on site, so you only pay the gap.'], ['Thanks', '/thanks', 'Thanks so much for getting in touch! Let us know if there’s anything else we can help with.']]
      : [['Free assessment', '/assess', 'We offer free on-site roof assessments. What suburb are you in?'], ['Warranty', '/warranty', 'Panels 25 years, inverter 10 years, workmanship 10 years.'], ['Finance', '/finance', '0% interest over 24 months with Brighte, subject to approval.'], ['Thanks', '/thanks', 'Thanks for reaching out! Chat soon ☀️']]
    replies.forEach(([title, shortcut, body]) => d.saved_replies.push({ id: id(), workspace_id: W, created_at: ago(150 * 1440), title, shortcut, body } satisfies SavedReply))

    // ─── AI Sales agents & flows ───────────────────────────────────────────
    const agentDefs = industry === 'dental'
      ? [
          { name: 'Ava — Front Desk', avatar: '🦷', personality: 'Warm, reassuring front-desk coordinator', tone: 75, greeting: 'Hi! I’m Ava, Harbour Smile’s virtual assistant. How can I help today?', status: 'active' as const },
          { name: 'Leo — Treatment Coordinator', avatar: '✨', personality: 'Knowledgeable cosmetic treatment coordinator who qualifies leads', tone: 55, greeting: 'Hi, I’m Leo! I help with Invisalign, whitening and veneers enquiries.', status: 'active' as const },
        ]
      : [{ name: 'Sol — Solar Advisor', avatar: '☀️', personality: 'Practical, friendly solar advisor', tone: 60, greeting: 'G’day! I’m Sol from Coastline Solar. Want a quote or help with an existing system?', status: 'active' as const }]
    const aiAgents: AiAgent[] = agentDefs.map((a, i) => ({
      id: id(), workspace_id: W, created_at: ago(120 * 1440), ...a, language: 'English (Australia)',
      instructions: industry === 'dental'
        ? 'Help patients book appointments, answer questions about treatments, prices and health funds. Never give clinical diagnoses. For pain or swelling, treat it as an emergency and hand off to reception.'
        : 'Qualify solar and battery leads by asking about their power bill, property type and timeline. Book free roof assessments. Hand off any fault or warranty issue to the service team.',
      channel_ids: [],
      handoff: { confidence_threshold: 0.55, keywords: industry === 'dental' ? ['complaint', 'refund', 'lawyer'] : ['refund', 'complaint', 'electric shock'], on_request: true, business_hours: 'never', lead_score_threshold: i === 1 ? 80 : null, route_to: { type: 'team', id: i === 0 ? salesTeam.id : supportTeam.id }, holding_message: 'Thanks for your patience — I’m bringing in a member of our team who’ll reply shortly. 🙏' },
      qualification: {
        questions: industry === 'dental'
          ? [
              { id: 'q1', question: 'Which treatment are you interested in?', property: 'treatment_interest', weight: 30, qualifying_answers: ['invisalign', 'veneers', 'implants'] },
              { id: 'q2', question: 'When are you hoping to start?', property: 'timeline', weight: 40, qualifying_answers: ['now', 'month', 'asap', 'soon', 'summer'] },
              { id: 'q3', question: 'Are you a new or existing patient?', property: 'patient_type', weight: 10, qualifying_answers: ['new'] },
            ]
          : [
              { id: 'q1', question: 'Roughly how much is your quarterly power bill?', property: 'quarterly_bill', weight: 40, qualifying_answers: ['500', '600', '700', '800', '900'] },
              { id: 'q2', question: 'Do you own the property?', property: 'property_type', weight: 30, qualifying_answers: ['yes', 'own'] },
            ],
        qualified_threshold: 60, qualified_outcome: 'Book consultation and notify sales', unqualified_outcome: 'Send nurture email sequence',
      },
      stats: { conversations: rng.int(180, 900), resolution_rate: rng.float(0.58, 0.82), handoff_rate: rng.float(0.12, 0.3), csat: rng.float(4.2, 4.9, 1), qualified_leads: rng.int(20, 140) },
      last_trained_at: ago(rng.int(60, 4000)),
    }))
    d.ai_agents.push(...aiAgents)
    // Assign agents to DM channels
    for (const c of dmChannels) {
      c.settings.ai_agent_id = aiAgents[c.type === 'instagram' && aiAgents[1] ? 1 : 0].id
      aiAgents[c.type === 'instagram' && aiAgents[1] ? 1 : 0].channel_ids.push(c.id)
    }

    const node = (nid: string, type: string, x: number, y: number, data: Record<string, any>): FlowNode => ({ id: nid, type, position: { x, y }, data })
    const edge = (s: string, t: string, h?: string, label?: string): FlowEdge => ({ id: `e-${s}-${t}-${h ?? ''}`, source: s, target: t, sourceHandle: h ?? null, label })
    const flows: { nodes: FlowNode[]; edges: FlowEdge[] }[] = industry === 'dental'
      ? [
          {
            nodes: [
              node('start', 'start', 0, 200, { label: 'Conversation starts' }),
              node('emerg', 'condition', 260, 200, { label: 'Emergency?', field: 'message', operator: 'contains', value: 'emergency, pain, toothache, swelling, bleeding, broken' }),
              node('tagE', 'tag_contact', 540, 60, { tag: 'emergency' }),
              node('hand', 'handoff', 800, 60, { team: 'Reception', message: 'I’m so sorry you’re in pain. I’m getting our reception team to find you the next emergency slot right now.' }),
              node('book', 'condition', 540, 320, { label: 'Wants to book?', field: 'message', operator: 'contains', value: 'book, appointment, available, slot' }),
              node('ptype', 'question', 800, 240, { text: 'Happy to help you book! Are you a new or existing patient?', property: 'patient_type' }),
              node('meet', 'book_meeting', 1060, 240, { text: 'Perfect — you can choose a time that suits here: https://harboursmile.com.au/book', link: 'https://harboursmile.com.au/book', duration: 30 }),
              node('crm', 'update_crm', 1320, 240, { property: 'lead_status', value: 'contacted' }),
              node('ai', 'ai_answer', 800, 440, { label: 'Answer from knowledge base', fallback: 'Let me check with the team.' }),
            ],
            edges: [edge('start', 'emerg'), edge('emerg', 'tagE', 'yes', 'Yes'), edge('tagE', 'hand'), edge('emerg', 'book', 'no', 'No'), edge('book', 'ptype', 'yes', 'Yes'), edge('ptype', 'meet'), edge('meet', 'crm'), edge('book', 'ai', 'no', 'No'), edge('ai', 'meet')],
          },
          {
            nodes: [
              node('start', 'start', 0, 160, { label: 'Conversation starts' }),
              node('hello', 'message', 240, 160, { text: 'Hi, I’m Leo! I help with smile makeovers. I’ll ask two quick questions so I can point you in the right direction.' }),
              node('q1', 'buttons', 500, 160, { text: 'Which treatment are you interested in?', options: ['Invisalign', 'Whitening', 'Veneers', 'Just a question'] }),
              node('q2', 'question', 780, 60, { text: 'Great choice! When are you hoping to start?', property: 'timeline' }),
              node('tag', 'tag_contact', 1040, 60, { tag: 'lead' }),
              node('score', 'condition', 1300, 60, { label: 'Lead score ≥ 30?', field: 'lead_score', operator: 'gte', value: '30' }),
              node('meet', 'book_meeting', 1560, 0, { text: 'You’re a great fit for a free consult. Book your 3D scan here: https://harboursmile.com.au/consult', link: 'https://harboursmile.com.au/consult' }),
              node('ai', 'ai_answer', 1040, 280, { label: 'Answer questions' }),
              node('end', 'end', 1820, 0, { text: 'Looking forward to seeing you! 😊' }),
            ],
            edges: [edge('start', 'hello'), edge('hello', 'q1'), edge('q1', 'q2', 'opt-0'), edge('q1', 'q2', 'opt-1'), edge('q1', 'q2', 'opt-2'), edge('q1', 'ai', 'opt-3'), edge('q2', 'tag'), edge('tag', 'score'), edge('score', 'meet', 'yes', 'Yes'), edge('score', 'ai', 'no', 'No'), edge('meet', 'end')],
          },
        ]
      : [
          {
            nodes: [
              node('start', 'start', 0, 160, { label: 'Conversation starts' }),
              node('fault', 'condition', 260, 160, { label: 'System fault?', field: 'message', operator: 'contains', value: 'fault, error, not working, red light, broken, zero' }),
              node('tag', 'tag_contact', 540, 40, { tag: 'service' }),
              node('hand', 'handoff', 800, 40, { team: 'Service & Support', message: 'Sorry about that! I’m passing you to our service team now — they’ll be in touch shortly.' }),
              node('ai', 'ai_answer', 540, 280, { label: 'Answer from knowledge base' }),
              node('bill', 'question', 800, 280, { text: 'To size a system for you, roughly how much is your quarterly power bill?', property: 'quarterly_bill' }),
            ],
            edges: [edge('start', 'fault'), edge('fault', 'tag', 'yes', 'Yes'), edge('tag', 'hand'), edge('fault', 'ai', 'no', 'No')],
          },
        ]
    aiAgents.forEach((a, i) => d.ai_flows.push({ id: id(), workspace_id: W, created_at: a.created_at, agent_id: a.id, name: 'Main flow', nodes: flows[i].nodes, edges: flows[i].edges, updated_at: ago(rng.int(60, 5000)) } satisfies AiFlow))

    // Knowledge base
    const kbItems: KnowledgeItem[] = []
    aiAgents.forEach((a, ai) => {
      const items = KNOWLEDGE[industry].filter((_, idx) => ai === 0 || idx % 2 === 0 || KNOWLEDGE[industry][idx].type === 'service')
      for (const k of items) {
        kbItems.push({ id: id(), workspace_id: W, created_at: ago(rng.int(1000, 90000)), agent_id: a.id, type: k.type, title: k.title, content: k.content, source_url: null, status: 'ready', embedding: mockEmbed(`${k.title}\n${k.content}`), tokens: Math.ceil(k.content.length / 4) })
      }
      kbItems.push({ id: id(), workspace_id: W, created_at: ago(20000), agent_id: a.id, type: 'url', title: industry === 'dental' ? 'harboursmile.com.au (12 pages)' : 'coastlinesolar.com.au (9 pages)', content: industry === 'dental' ? 'Harbour Smile Dental offers gentle family, cosmetic and emergency dentistry in Surry Hills and Chatswood. Book online 24/7.' : 'Coastline Solar & Electrical designs and installs solar, batteries and EV chargers across South East Queensland.', source_url: industry === 'dental' ? 'https://harboursmile.com.au' : 'https://coastlinesolar.com.au', status: 'ready', embedding: null, tokens: 1840 })
      kbItems.push({ id: id(), workspace_id: W, created_at: ago(30000), agent_id: a.id, type: 'document', title: industry === 'dental' ? 'Patient-FAQ-2026.pdf' : 'Product-Brochure-2026.pdf', content: industry === 'dental' ? 'Cancellations require 24 hours notice or a $50 fee applies. Please arrive 10 minutes early for your first visit to complete forms.' : 'All installations are completed by CEC-accredited installers and include a full safety inspection and app monitoring setup.', source_url: null, status: 'ready', embedding: null, tokens: 3200 })
    })
    for (const k of kbItems) if (!k.embedding) k.embedding = mockEmbed(`${k.title}\n${k.content}`)
    d.knowledge_items.push(...kbItems)

    // ─── Contacts ──────────────────────────────────────────────────────────
    const contactCount = n(60)
    const contacts: Contact[] = []
    const usedNames = new Set<string>()
    for (let i = 0; i < contactCount; i++) {
      let name = ''
      do name = `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`
      while (usedNames.has(name))
      usedNames.add(name)
      const [first, last] = name.split(' ')
      const status = rng.weighted<Contact['lead_status']>([['new', 25], ['contacted', 25], ['qualified', 18], ['customer', 20], ['unqualified', 7], ['lost', 5]])
      const score = status === 'qualified' ? rng.int(60, 95) : status === 'customer' ? rng.int(70, 100) : status === 'new' ? rng.int(5, 40) : rng.int(20, 70)
      const created = rng.int(1, 240) * 1440
      contacts.push({
        id: id(), workspace_id: W, created_at: ago(created), name,
        email: rng.chance(0.85) ? `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, '') + rng.pick(['@gmail.com', '@outlook.com', '@bigpond.com', '@icloud.com']) : null,
        phone: rng.chance(0.8) ? `+61 4${rng.int(10, 99)} ${rng.int(100, 999)} ${rng.int(100, 999)}` : null,
        avatar_url: null, company: rng.chance(0.25) ? rng.pick(COMPANIES) : null, city: rng.pick(cities),
        lead_status: status, lead_score: score, deal_value: status === 'qualified' || status === 'customer' ? rng.pick(industry === 'dental' ? [249, 690, 1450, 4900, 5800, 9000] : [5490, 7990, 11990, 1690, 65000]) : 0,
        tags: rng.pickN(tagNames, rng.int(0, 3)), owner_id: rng.chance(0.6) ? rng.pick(agentIds) : null,
        source: rng.pick(['facebook', 'instagram', 'website', 'google', 'referral', 'whatsapp', 'meta lead form']),
        custom: { avatar_colour: avatarColour(name), ...(industry === 'dental' ? { patient_type: rng.pick(['New', 'Existing']), health_fund: rng.pick(['Bupa', 'Medibank', 'HCF', 'nib', 'None']) } : { quarterly_bill: rng.pick(['$350', '$520', '$680', '$900']), property_type: rng.pick(['House', 'Townhouse', 'Commercial']) }) },
        qualification: status === 'qualified' || status === 'customer'
          ? (industry === 'dental' ? [{ question: 'Which treatment are you interested in?', answer: rng.pick(['Invisalign', 'Veneers', 'Whitening']) }, { question: 'When are you hoping to start?', answer: rng.pick(['Next month', 'ASAP', 'Before summer']) }] : [{ question: 'Roughly how much is your quarterly power bill?', answer: rng.pick(['About $650', '$800+', 'Around $500']) }, { question: 'Do you own the property?', answer: 'Yes' }])
          : [],
        crm_sync: { provider: 'HubSpot', status: rng.weighted([['synced', 70], ['pending', 20], ['error', 5], ['off', 5]]), synced_at: ago(rng.int(5, 3000)), external_id: `hs_${rng.int(100000, 999999)}` },
        do_not_call: rng.chance(0.05), consent_sms: rng.chance(0.7), last_seen_at: ago(rng.int(10, 20000)), merged_into: null,
      })
    }
    // Two deliberate duplicates for the merge feature
    for (const src of contacts.slice(0, 2)) {
      contacts.push({ ...src, id: id(), created_at: ago(rng.int(10, 100) * 1440), email: src.email, phone: null, tags: [], source: 'instagram', lead_score: 15, lead_status: 'new', deal_value: 0, qualification: [], owner_id: null })
    }
    d.contacts.push(...contacts)

    for (const c of contacts) {
      const ch = rng.pick(dmChannels)
      d.contact_identities.push({ id: id(), workspace_id: W, created_at: c.created_at, contact_id: c.id, channel_type: ch.type, channel_id: ch.id, external_id: `${ch.type}_${rng.int(1e6, 9e6)}`, handle: ch.type === 'whatsapp' || ch.type === 'sms' ? (c.phone ?? '') : ch.type === 'email' ? (c.email ?? '') : `@${c.name.toLowerCase().replace(/\W/g, '')}` } satisfies ContactIdentity)
      if (rng.chance(0.35)) {
        const ch2 = rng.pick(dmChannels.filter((x) => x.id !== ch.id))
        if (ch2) d.contact_identities.push({ id: id(), workspace_id: W, created_at: c.created_at, contact_id: c.id, channel_type: ch2.type, channel_id: ch2.id, external_id: `${ch2.type}_${rng.int(1e6, 9e6)}`, handle: ch2.type === 'whatsapp' ? (c.phone ?? '') : `@${c.name.toLowerCase().replace(/\W/g, '')}` })
      }
    }

    // ─── Conversations & messages ──────────────────────────────────────────
    const convCount = n(80)
    const scripts = SCRIPTS[industry]
    for (let i = 0; i < convCount; i++) {
      const contact = contacts[i % contacts.length]
      const idents = d.contact_identities.filter((x) => x.contact_id === contact.id)
      const ident = idents[i < contacts.length ? 0 : idents.length - 1]
      const channel = channels.find((c) => c.id === ident.channel_id)!
      const script = rng.chance(0.75) ? rng.pick(scripts) : { topic: 'Quick question', tags: [], lines: [{ from: 'contact' as const, text: rng.pick(GENERIC_INBOUND[industry]) }] }
      const state = rng.weighted<'bot' | 'needs_human' | 'mine' | 'unassigned' | 'closed' | 'snoozed'>([['bot', 22], ['needs_human', 14], ['mine', 14], ['unassigned', 16], ['closed', 26], ['snoozed', 8]])
      const agent = aiAgents.find((a) => a.id === channel.settings.ai_agent_id) ?? aiAgents[0]
      const endMin = i < 6 ? rng.int(2, 60) : rng.int(30, 14 * 1440)
      const long = i === 3 || i === 11
      const lines = long ? Array.from({ length: 140 }, (_, k) => scripts[k % scripts.length].lines[k % scripts[k % scripts.length].lines.length]) : script.lines
      const convId = id()
      const step = long ? 180 : rng.int(1, 6)
      const startMin = endMin + lines.length * step
      let lastInbound: string | null = null
      lines.forEach((ln, k) => {
        const at = ago(startMin - k * step)
        const isHuman = ln.from === 'human'
        if (ln.from === 'contact') lastInbound = at
        d.messages.push({
          id: id(), workspace_id: W, created_at: at, conversation_id: convId,
          direction: ln.from === 'contact' ? 'inbound' : 'outbound', sender_type: ln.from,
          sender_id: ln.from === 'contact' ? contact.id : ln.from === 'ai' ? agent.id : isHuman ? rng.pick(agentIds) : null,
          kind: 'text', body: ln.text, attachments: [], status: ln.from === 'contact' ? 'delivered' : 'read',
          meta: ln.from === 'ai' ? { confidence: rng.float(0.62, 0.97) } : {},
        } satisfies Message)
      })
      // Sprinkle media, voice notes and an internal note
      if (i % 9 === 1) d.messages.push({ id: id(), workspace_id: W, created_at: ago(endMin + 1), conversation_id: convId, direction: 'inbound', sender_type: 'contact', sender_id: contact.id, kind: 'image', body: '', attachments: [{ type: 'image', url: placeholderImage('photo.jpg', rng.int(0, 360), 800, 600), name: 'photo.jpg', size: 184000 }], status: 'delivered', meta: {} })
      if (i % 11 === 2) d.messages.push({ id: id(), workspace_id: W, created_at: ago(endMin + 0.5), conversation_id: convId, direction: 'inbound', sender_type: 'contact', sender_id: contact.id, kind: 'audio', body: '', attachments: [{ type: 'audio', url: '', name: 'Voice note', duration: rng.int(4, 38) }], status: 'delivered', meta: {} })
      if (i % 7 === 0) d.messages.push({ id: id(), workspace_id: W, created_at: ago(endMin - 0.2), conversation_id: convId, direction: 'outbound', sender_type: 'human', sender_id: rng.pick(agentIds), kind: 'note', body: rng.pick(['Called them back, no answer. Try again after 3pm.', 'VIP — please prioritise.', 'Sent pricing PDF via email.', '@Mark can you check health fund cover?']), attachments: [], status: 'sent', meta: {} })
      const convMsgs = d.messages.filter((m) => m.conversation_id === convId && m.kind !== 'note')
      const last = convMsgs.sort((a, b) => a.created_at.localeCompare(b.created_at)).at(-1)!
      // WhatsApp/Meta window demo: make some last inbound older than 24h
      d.conversations.push({
        id: convId, workspace_id: W, created_at: ago(startMin), contact_id: contact.id, channel_id: channel.id, channel_type: channel.type,
        status: state === 'closed' ? 'closed' : state === 'snoozed' ? 'snoozed' : 'open',
        handled_by: state === 'bot' ? 'bot' : 'human', needs_human: state === 'needs_human',
        assignee_id: state === 'mine' ? owner.id : state === 'unassigned' || state === 'bot' || state === 'needs_human' ? null : rng.pick(agentIds),
        ai_agent_id: agent.id, unread_count: state === 'closed' ? 0 : last.direction === 'inbound' ? rng.int(1, 4) : 0,
        last_message_at: last.created_at, last_message_preview: last.body.slice(0, 140) || (last.kind === 'audio' ? '🎤 Voice note' : '📷 Photo'),
        last_inbound_at: lastInbound, tags: script.tags, snoozed_until: state === 'snoozed' ? ahead(rng.int(60, 3000)) : null,
        priority: script.tags.includes('emergency') || script.tags.includes('complaint') ? 'high' : 'normal', subject: script.topic,
      } satisfies Conversation)
    }

    // Handoff events + AI logs
    for (const c of d.conversations.filter((x) => x.workspace_id === W && x.needs_human)) {
      d.handoff_events.push({ id: id(), workspace_id: W, created_at: c.last_message_at, conversation_id: c.id, agent_id: c.ai_agent_id, reason: rng.pick(['Contact asked to speak with a person', 'AI confidence 41% is below the 55% threshold', 'Matched handoff keyword “complaint”', 'Flow reached a “Handoff to human” step']), rule: rng.pick(['human_request', 'confidence', 'keyword']), confidence: rng.float(0.3, 0.6), resolved_at: null } satisfies HandoffEvent)
    }
    const kbByAgent = (aid: string) => kbItems.filter((k) => k.agent_id === aid)
    for (let i = 0; i < n(40); i++) {
      const a = rng.pick(aiAgents)
      const k = rng.pick(kbByAgent(a.id))
      d.ai_logs.push({ id: id(), workspace_id: W, created_at: ago(rng.int(10, 20000)), agent_id: a.id, conversation_id: null, question: rng.pick([...GENERIC_INBOUND[industry], ...scripts.map((s) => s.lines[0].text)]), answer: k.content.split('. ').slice(0, 2).join('. ') + '.', confidence: rng.float(0.35, 0.97), knowledge_ids: [k.id], rating: rng.weighted([['up', 50], [null, 38], ['down', 12]]), corrected: false } satisfies AiLog)
    }

    // ─── Media & posts ─────────────────────────────────────────────────────
    const media: MediaAsset[] = MEDIA_LIBRARY.map((m, i) => ({
      id: id(), workspace_id: W, created_at: ago((i + 1) * 3 * 1440), type: m.type, url: placeholderImage(industry === 'solar' ? m.name.replace(/smile|clinic|dental|whitening|invisalign|kids|dr-patel|flossing/, 'solar') : m.name, industry === 'solar' ? (m.hue + 20) % 360 : m.hue, m.w, m.h),
      thumbnail_url: null, name: industry === 'solar' ? m.name.replace(/smile|clinic|dental|whitening|invisalign|kids|dr-patel|flossing/, 'solar') : m.name, width: m.w, height: m.h, size: rng.int(180, 4800) * 1000,
      alt_text: rng.chance(0.7) ? `Promotional image: ${m.name.replace(/[-.]/g, ' ').replace(/(jpg|png|mp4)$/, '').trim()}` : '', duration: m.type === 'video' ? rng.int(12, 58) : null, folder: rng.pick(['Campaigns', 'Team', 'Before & after', 'General']),
    }))
    d.media_assets.push(...media)
    const captions = POST_CAPTIONS[industry]
    const postCount = n(30)
    for (let i = 0; i < postCount; i++) {
      const offsetDays = Math.round((i / postCount) * 42) - 21 + rng.float(-0.4, 0.4)
      const past = offsetDays < 0
      const status: Post['status'] = past ? rng.weighted([['published', 88], ['failed', 12]]) : rng.weighted([['scheduled', 55], ['pending_approval', 15], ['approved', 10], ['draft', 20]])
      const type = rng.weighted<Post['post_type']>([['feed', 50], ['carousel', 15], ['reel', 20], ['story', 8], ['video', 7]])
      const when = new Date(T + offsetDays * 864e5)
      when.setHours(rng.pick([8, 9, 12, 17, 18, 19]), rng.pick([0, 15, 30]), 0, 0)
      const targets = rng.pickN(postChannels.filter((c) => c.status !== 'error' || status === 'failed'), rng.int(1, 3))
      const post: Post = {
        id: id(), workspace_id: W, created_at: new Date(when.getTime() - 3 * 864e5).toISOString(), body: captions[i % captions.length], post_type: type, status,
        scheduled_at: status === 'draft' ? null : when.toISOString(), published_at: status === 'published' ? when.toISOString() : null,
        media_ids: type === 'carousel' ? rng.pickN(media.filter((m) => m.type === 'image'), 3).map((m) => m.id) : type === 'reel' || type === 'video' ? [rng.pick(media.filter((m) => m.type === 'video')).id] : rng.chance(0.8) ? [rng.pick(media).id] : [],
        created_by: rng.pick([owner.id, ...agentIds]), approved_by: ['approved', 'scheduled', 'published'].includes(status) ? DEMO_USERS[1].id : null,
        recurrence: i % 10 === 4 ? 'weekly' : 'none', first_comment: null, tags: [], error: status === 'failed' ? 'TikTok access token revoked. Reconnect the channel and retry.' : null, approval_note: null,
      }
      d.posts.push(post)
      for (const c of targets) {
        const failed = status === 'failed' && (c.status === 'error' || c === targets[0])
        const reach = rng.int(300, 9000)
        d.post_targets.push({
          id: id(), workspace_id: W, created_at: post.created_at, post_id: post.id, channel_id: c.id, channel_type: c.type, body_override: c.type === 'linkedin' ? post.body.replace(/[#][A-Za-z]+/g, '').trim() : null,
          status: status === 'published' ? 'published' : failed ? 'failed' : status === 'scheduled' ? 'scheduled' : status === 'failed' ? 'published' : 'pending',
          external_id: status === 'published' ? `${c.type}_post_${rng.int(1e5, 9e5)}` : null, error: failed ? post.error : null, attempts: failed ? 3 : status === 'published' ? 1 : 0,
          published_at: status === 'published' ? post.published_at : null,
          metrics: status === 'published' ? { likes: Math.round(reach * rng.float(0.02, 0.08)), comments: rng.int(0, 40), shares: rng.int(0, 25), reach, impressions: Math.round(reach * 1.6), clicks: rng.int(5, 220) } : { likes: 0, comments: 0, shares: 0, reach: 0, impressions: 0, clicks: 0 },
        } satisfies PostTarget)
      }
    }

    // ─── Comments & rules ──────────────────────────────────────────────────
    const publishedPosts = d.posts.filter((p) => p.workspace_id === W && p.status === 'published')
    const commentCount = n(150)
    for (let i = 0; i < commentCount; i++) {
      const sentiment = rng.weighted<Comment['sentiment']>([['positive', 38], ['question', 22], ['neutral', 14], ['lead', 14], ['negative', 12]])
      const post = rng.pick(publishedPosts)
      const pt = d.post_targets.filter((t) => t.post_id === post.id)
      const ch = channels.find((c) => c.id === rng.pick(pt).channel_id && commentChannels.includes(c)) ?? rng.pick(commentChannels)
      const author = `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`
      const status = rng.weighted<Comment['status']>([['unreplied', 45], ['replied', 45], ['hidden', 10]])
      const body = rng.pick(COMMENTS[industry][sentiment])
      const cm: Comment = {
        id: id(), workspace_id: W, created_at: ago(rng.int(5, 20 * 1440)), channel_id: ch.id, channel_type: ch.type, post_id: post.id, post_title: post.body.slice(0, 70),
        post_thumbnail: post.media_ids[0] ? media.find((m) => m.id === post.media_ids[0])?.url ?? null : null, contact_id: null, parent_id: null,
        author_name: author, author_avatar: null, is_own: false, body, sentiment, status: sentiment === 'negative' && status === 'hidden' ? 'hidden' : status === 'hidden' ? 'unreplied' : status,
        liked: rng.chance(0.4), rule_id: null,
        ai_suggestion: sentiment === 'lead' ? 'Thanks for your interest! We’ve sent you a DM with pricing and available times. 😊' : sentiment === 'question' ? 'Great question! Yes we do — send us a DM and we’ll share all the details.' : sentiment === 'negative' ? 'We’re really sorry to hear this. Please DM us so we can make it right.' : 'Thank you so much! We really appreciate it. 🧡',
      }
      d.comments.push(cm)
      if (cm.status === 'replied') {
        d.comments.push({ ...cm, id: id(), created_at: new Date(new Date(cm.created_at).getTime() + rng.int(5, 240) * 60000).toISOString(), parent_id: cm.id, author_name: ch.name, is_own: true, body: cm.ai_suggestion!, sentiment: 'neutral', status: 'replied', liked: false, ai_suggestion: null })
      }
    }
    const rules: Omit<CommentRule, 'id' | 'workspace_id' | 'created_at'>[] = industry === 'dental'
      ? [
          { name: 'Price enquiries → DM', keywords: ['how much', 'price', 'cost'], channel_types: ['facebook', 'instagram'], action: 'auto_dm', reply_text: 'Hi! Thanks for asking 😊 Here’s our price list: https://harboursmile.com.au/prices — want me to book you in?', tag: null, enabled: true, match_count: 42 },
          { name: 'Hide spam links', keywords: ['crypto', 'bit.ly', 'free followers', 'dm for promo'], channel_types: [], action: 'hide', reply_text: null, tag: null, enabled: true, match_count: 17 },
          { name: 'Tag Invisalign leads', keywords: ['invisalign', 'braces', 'aligners'], channel_types: [], action: 'tag', reply_text: null, tag: 'lead', enabled: true, match_count: 23 },
          { name: 'Thank-you auto reply', keywords: ['thank you', 'thanks team'], channel_types: ['facebook'], action: 'auto_reply', reply_text: 'You’re so welcome! See you at your next visit 🧡', tag: null, enabled: false, match_count: 5 },
        ]
      : [
          { name: 'Quote requests → DM', keywords: ['quote', 'how much', 'price'], channel_types: [], action: 'auto_dm', reply_text: 'Thanks! We’ve sent you a DM to get your free quote started ☀️', tag: null, enabled: true, match_count: 28 },
          { name: 'Hide spam', keywords: ['crypto', 'giveaway', 'bit.ly'], channel_types: [], action: 'hide', reply_text: null, tag: null, enabled: true, match_count: 9 },
        ]
    rules.forEach((r) => d.comment_rules.push({ id: id(), workspace_id: W, created_at: ago(90 * 1440), ...r }))

    // ─── Voice ─────────────────────────────────────────────────────────────
    const voiceAgent: VoiceAgent = {
      id: id(), workspace_id: W, created_at: ago(100 * 1440), name: industry === 'dental' ? 'Ava — Reception Line' : 'Sol — Sales Line', voice_id: industry === 'dental' ? 'aria-au' : 'jack-au',
      language: 'English', accent: 'Australian', speed: 1, personality: industry === 'dental' ? 'Calm, warm and patient' : 'Upbeat, direct and helpful',
      greeting: industry === 'dental' ? 'Good morning, thanks for calling Harbour Smile Dental. This is Ava, how can I help?' : 'Coastline Solar, this is Sol. How can I help?',
      instructions: industry === 'dental' ? 'Answer calls, book appointments, handle emergencies by transferring to reception. Confirm bookings by SMS.' : 'Qualify leads, book roof assessments and send a confirmation SMS. Transfer service issues.',
      knowledge_agent_id: aiAgents[0].id, status: 'active', use_cases: { inbound: true, missed_call_callback: true, speed_to_lead: true, outbound: industry === 'dental' },
    }
    d.voice_agents.push(voiceAgent)
    d.voice_flows.push({
      id: id(), workspace_id: W, created_at: voiceAgent.created_at, voice_agent_id: voiceAgent.id, updated_at: ago(3000),
      nodes: [
        node('greet', 'greeting', 0, 180, { text: voiceAgent.greeting }),
        node('intent', 'ask_question', 260, 180, { text: 'Are you calling to book, about an existing appointment, or something else?', variable: 'intent' }),
        node('cond', 'condition', 540, 180, { label: 'Emergency or complaint?', value: 'emergency, pain, complaint, billing' }),
        node('xfer', 'transfer', 820, 40, { target: industry === 'dental' ? 'Reception team' : 'Service team', number: '+61 2 9160 4400' }),
        node('ai', 'ai_conversation', 820, 240, { goal: 'Answer questions and offer a booking', max_turns: 12 }),
        node('book', 'book_appointment', 1100, 180, { calendar: 'Google Calendar — Clinic', duration: 30 }),
        node('sms', 'send_sms', 1360, 180, { text: 'You’re booked! Reply C to confirm or call us to change. — ' + ws.name }),
        node('vm', 'voicemail', 1100, 360, { text: 'Sorry we missed you — please leave your name and number.' }),
        node('end', 'end_call', 1620, 220, { text: 'Thanks for calling, have a lovely day!' }),
      ],
      edges: [edge('greet', 'intent'), edge('intent', 'cond'), edge('cond', 'xfer', 'yes', 'Yes'), edge('cond', 'ai', 'no', 'No'), edge('ai', 'book'), edge('book', 'sms'), edge('sms', 'end'), edge('ai', 'vm', 'fallback', 'No answer'), edge('vm', 'end')],
    } satisfies VoiceFlow)
    const numbers: PhoneNumber[] = (industry === 'dental' ? ['+61 2 9160 4400', '+61 2 8015 2210', '+61 1800 764 842'] : ['+61 7 3040 2200'])
      .map((num, i) => ({ id: id(), workspace_id: W, created_at: ago(200 * 1440), number: num, friendly_name: ['Main line', 'Chatswood', 'Toll-free ads line'][i] ?? 'Main line', country: 'AU', type: num.includes('1800') ? 'toll_free' : 'local', voice_agent_id: i === 1 ? null : voiceAgent.id, routing: i === 1 ? 'team' : 'ai', route_target_id: i === 1 ? salesTeam.id : null, business_hours_only: i === 1, after_hours: 'ai', monthly_cost: num.includes('1800') ? 25 : 8, status: 'active', capabilities: { voice: true, sms: !num.includes('1800') } }))
    d.phone_numbers.push(...numbers)
    const campaign: CallCampaign = {
      id: id(), workspace_id: W, created_at: ago(20 * 1440), name: industry === 'dental' ? 'Overdue check-up reminders' : 'Battery rebate follow-up', voice_agent_id: voiceAgent.id, status: 'running',
      contact_ids: contacts.filter((c) => c.consent_sms && !c.do_not_call).slice(0, n(24)).map((c) => c.id), schedule_start: ago(3 * 1440),
      call_window: { start: '10:00', end: '17:30', days: [1, 2, 3, 4, 5], timezone: ws.timezone }, retry: { max_attempts: 2, interval_minutes: 240 }, consent_confirmed: true, dnc_list: ['+61 400 111 222'],
      stats: { total: n(24), called: n(15), connected: n(9), booked: n(4) },
    }
    d.call_campaigns.push(campaign, { ...campaign, id: id(), name: industry === 'dental' ? 'Invisalign consult no-shows' : 'Commercial solar outreach', status: 'draft', contact_ids: [], schedule_start: ahead(3 * 1440), stats: { total: 0, called: 0, connected: 0, booked: 0 }, consent_confirmed: false })
    const callCount = industry === 'dental' ? 25 : 8
    const callScripts = CALL_SCRIPTS[industry]
    for (let i = 0; i < callCount; i++) {
      const script = callScripts[i % callScripts.length]
      const missed = i % 8 === 5
      const contact = rng.pick(contacts)
      let t = 0
      const transcript = missed ? [] : script.lines.map(([speaker, text]) => {
        const l = { speaker, text, t }
        t += Math.round(text.length / 14) + rng.int(1, 3)
        return l
      })
      const duration = missed ? 0 : t + rng.int(4, 40)
      const direction = script.use_case === 'inbound' ? 'inbound' : 'outbound'
      d.calls.push({
        id: id(), workspace_id: W, created_at: ago(i * rng.int(120, 700) + 30), contact_id: contact.id, voice_agent_id: voiceAgent.id, phone_number_id: numbers[0].id, campaign_id: script.use_case === 'outbound' ? campaign.id : null,
        direction, status: missed ? 'missed' : 'completed', outcome: missed ? 'no_answer' : script.outcome, handled_by: script.outcome === 'transferred' ? 'human' : 'ai', agent_user_id: script.outcome === 'transferred' ? DEMO_USERS[2].id : null,
        use_case: script.use_case, from_number: direction === 'inbound' ? (contact.phone ?? '+61 400 000 000') : numbers[0].number, to_number: direction === 'inbound' ? numbers[0].number : (contact.phone ?? '+61 400 000 000'),
        started_at: ago(i * rng.int(120, 700) + 30), duration_sec: duration, cost: Math.round(duration * 0.0025 * 100) / 100, recording_url: missed ? null : 'mock://recording', transcript,
        summary: missed ? null : script.outcome === 'booked' ? `${contact.name.split(' ')[0]} booked an appointment. Confirmation SMS sent.` : script.outcome === 'transferred' ? 'Billing question — transferred to the practice manager.' : script.outcome === 'not_interested' ? 'Contact is not interested (moved interstate). Records updated.' : script.outcome === 'callback' ? 'Contact asked for a callback next Tuesday afternoon.' : 'Caller’s question answered by the AI agent.',
        sentiment: missed ? null : script.outcome === 'not_interested' ? 'neutral' : script.outcome === 'transferred' ? 'negative' : 'positive', notes: null,
      } satisfies Call)
    }

    // ─── Ads ───────────────────────────────────────────────────────────────
    const accountDefs: { platform: AdAccount['platform']; name: string }[] = industry === 'dental'
      ? [{ platform: 'meta', name: 'Harbour Smile — Meta Ads' }, { platform: 'google', name: 'Harbour Smile — Google Ads' }, { platform: 'tiktok', name: 'Harbour Smile — TikTok Ads' }]
      : [{ platform: 'meta', name: 'Coastline Solar — Meta' }, { platform: 'linkedin', name: 'Coastline Solar — LinkedIn' }]
    const accounts: AdAccount[] = accountDefs.map((a) => ({ id: id(), workspace_id: W, created_at: ago(180 * 1440), ...a, external_id: `act_${rng.int(1e8, 9e8)}`, currency: 'AUD', status: 'connected', connected_at: ago(180 * 1440), cpl_target: industry === 'dental' ? 35 : 60 }))
    d.ad_accounts.push(...accounts)
    const campaignDefs = AD_CAMPAIGNS[industry]
    campaignDefs.forEach((cd, i) => {
      const account = cd.name.startsWith('TikTok') ? accounts.find((a) => a.platform === 'tiktok')! : cd.name.startsWith('Google') || cd.name.includes('Search') || cd.name.includes('Near Me') ? (accounts.find((a) => a.platform === 'google') ?? accounts[0]) : cd.name.includes('LinkedIn') ? (accounts.find((a) => a.platform === 'linkedin') ?? accounts[0]) : accounts[0]
      const status = rng.weighted<AdCampaign['status']>([['active', 65], ['paused', 20], ['rejected', 5], ['ended', 10]])
      const budget = rng.pick([20, 30, 40, 50, 75, 100, 150])
      const camp: AdCampaign = { id: id(), workspace_id: W, created_at: ago(rng.int(35, 120) * 1440), ad_account_id: account.id, platform: account.platform, name: cd.name, objective: cd.objective, status: i === 7 ? 'rejected' : status, daily_budget: budget, start_date: day(-rng.int(35, 90)), end_date: status === 'ended' ? day(-rng.int(1, 5)) : null, audience: { locations: industry === 'dental' ? ['Sydney NSW +15km'] : ['Brisbane QLD +40km'], age_min: 25, age_max: 60, interests: industry === 'dental' ? ['Cosmetic dentistry', 'Weddings', 'Health & wellness'] : ['Home improvement', 'Renewable energy', 'Electric vehicles'], genders: 'all' } }
      d.ad_campaigns.push(camp)
      const quality = rng.float(0.6, 1.5)
      const totals = { spend: 0, impressions: 0, clicks: 0, leads: 0, revenue: 0 }
      for (let k = 29; k >= 0; k--) {
        const running = camp.status === 'active' || (camp.status === 'paused' && k > 6) || (camp.status === 'ended' && k > 4) || (camp.status === 'rejected' && k > 10)
        const spend = running ? Math.round(budget * rng.float(0.75, 1.08) * (k === 1 && i === 0 ? 1.9 : 1) * 100) / 100 : 0
        const impressions = Math.round(spend * rng.float(55, 140))
        const clicks = Math.round(impressions * rng.float(0.008, 0.032))
        const leads = cd.objective === 'awareness' ? Math.round(clicks * 0.01) : Math.round(clicks * rng.float(0.04, 0.14) * quality)
        const revenue = Math.round(leads * rng.float(90, 320))
        d.ad_metrics_daily.push({ id: id(), workspace_id: W, created_at: ago(k * 1440), campaign_id: camp.id, date: day(-k), spend, impressions, clicks, leads, revenue } satisfies AdMetricDaily)
        totals.spend += spend; totals.impressions += impressions; totals.clicks += clicks; totals.leads += leads; totals.revenue += revenue
      }
      const sets = rng.int(2, 3)
      for (let s = 0; s < sets; s++) {
        const share = s === 0 ? 0.55 : s === 1 ? 0.3 : 0.15
        const split = (x: number) => Math.round(x * share * 100) / 100
        const set: AdSet = { id: id(), workspace_id: W, created_at: camp.created_at, campaign_id: camp.id, name: ['Broad — 25–54', 'Lookalike 1% — Patients', 'Retargeting — 30 days'][s], status: camp.status === 'active' && s === 2 ? 'paused' : camp.status, daily_budget: Math.round(budget * share), audience_summary: ['Broad targeting, ages 25–54', 'Lookalike of customer list (1%)', 'Website visitors in last 30 days'][s], totals: { spend: split(totals.spend), impressions: Math.round(totals.impressions * share), clicks: Math.round(totals.clicks * share), leads: Math.round(totals.leads * share), revenue: Math.round(totals.revenue * share) } }
        d.ad_sets.push(set)
        for (let a = 0; a < 2; a++) {
          const s2 = a === 0 ? 0.65 : 0.35
          const headline = AD_HEADLINES[industry][(i + a) % AD_HEADLINES[industry].length]
          d.ads.push({ id: id(), workspace_id: W, created_at: camp.created_at, campaign_id: camp.id, ad_set_id: set.id, name: `${headline} — ${a === 0 ? 'Image' : 'Video'}`, status: camp.status === 'rejected' && a === 0 ? 'rejected' : set.status, creative: { headline, body: captions[(i + a) % captions.length], media_url: media[(i + a) % media.length].url, cta: cd.objective === 'leads' ? 'Get quote' : cd.objective === 'messages' ? 'Send message' : 'Learn more' }, rejection_reason: camp.status === 'rejected' && a === 0 ? 'Ad makes claims about health outcomes that are not permitted by advertising policy.' : null, totals: { spend: Math.round(set.totals.spend * s2 * 100) / 100, impressions: Math.round(set.totals.impressions * s2), clicks: Math.round(set.totals.clicks * s2), leads: Math.round(set.totals.leads * s2), revenue: Math.round(set.totals.revenue * s2) } } satisfies Ad)
        }
      }
    })
    const wsCampaigns = d.ad_campaigns.filter((c) => c.workspace_id === W)
    const alerts: Omit<AdAlert, 'id' | 'workspace_id' | 'created_at'>[] = [
      { campaign_id: wsCampaigns[0].id, type: 'spend_spike', severity: 'warning', message: `Spend on “${wsCampaigns[0].name}” yesterday was 90% above its 7-day average.`, resolved: false },
      { campaign_id: wsCampaigns[1].id, type: 'cpl_above_target', severity: 'critical', message: `CPL on “${wsCampaigns[1].name}” is $${industry === 'dental' ? 58.4 : 96.2} against a $${accounts[0].cpl_target} target.`, resolved: false },
    ]
    const rejected = wsCampaigns.find((c) => c.status === 'rejected')
    if (rejected) alerts.push({ campaign_id: rejected.id, type: 'ad_rejected', severity: 'critical', message: `An ad in “${rejected.name}” was rejected: health outcome claims are not permitted.`, resolved: false })
    alerts.forEach((a, i) => d.ad_alerts.push({ id: id(), workspace_id: W, created_at: ago((i + 1) * 300), ...a }))
    const forms: LeadForm[] = [
      { id: id(), workspace_id: W, created_at: ago(60 * 1440), ad_account_id: accounts[0].id, campaign_id: wsCampaigns[0].id, platform: accounts[0].platform, name: industry === 'dental' ? 'Invisalign Free Consult Form' : 'Free Solar Quote Form', fields: industry === 'dental' ? ['full_name', 'email', 'phone', 'treatment_interest', 'preferred_time'] : ['full_name', 'email', 'phone', 'quarterly_bill', 'property_type'], routing: { inbox: true, ai_agent_id: aiAgents[aiAgents.length > 1 ? 1 : 0].id, voice_agent_id: voiceAgent.id, speed_to_lead: true }, leads_count: 0 },
      { id: id(), workspace_id: W, created_at: ago(40 * 1440), ad_account_id: accounts[0].id, campaign_id: wsCampaigns[1].id, platform: accounts[0].platform, name: industry === 'dental' ? 'Whitening Offer Form' : 'Battery Rebate Check', fields: ['full_name', 'email', 'phone'], routing: { inbox: true, ai_agent_id: aiAgents[0].id, voice_agent_id: null, speed_to_lead: false }, leads_count: 0 },
    ]
    for (const form of forms) {
      const leads = rng.int(6, 14)
      for (let k = 0; k < leads; k++) {
        const c = rng.pick(contacts)
        d.lead_submissions.push({ id: id(), workspace_id: W, created_at: ago(rng.int(30, 20 * 1440)), lead_form_id: form.id, contact_id: c.id, data: { full_name: c.name, email: c.email ?? '', phone: c.phone ?? '' }, routed: { inbox: true, ai: true, voice_call_id: null } } satisfies LeadSubmission)
      }
      form.leads_count = leads
    }
    d.lead_forms.push(...forms)

    // ─── CRM: pipeline, deals, tasks, notes ────────────────────────────────
    const pipeline: Pipeline = {
      id: id(), workspace_id: W, created_at: ago(300 * 1440), name: industry === 'dental' ? 'Treatment pipeline' : 'Sales pipeline',
      stages: (industry === 'dental' ? ['New enquiry', 'Consult booked', 'Treatment plan sent', 'Accepted', 'Completed'] : ['New lead', 'Assessment booked', 'Quote sent', 'Won', 'Installed']).map((s, i) => ({ id: `s${i + 1}`, name: s, colour: ['#67ADED', '#FF9D2A', '#F57722', '#2F9E6B', '#393939'][i], probability: [0.1, 0.3, 0.5, 0.9, 1][i] })),
    }
    d.pipelines.push(pipeline)
    contacts.filter((c) => c.deal_value > 0 || c.lead_status === 'contacted').slice(0, n(24)).forEach((c, i) => {
      d.deals.push({ id: id(), workspace_id: W, created_at: ago(rng.int(1, 60) * 1440), pipeline_id: pipeline.id, stage_id: pipeline.stages[i % 5].id, contact_id: c.id, title: industry === 'dental' ? `${rng.pick(['Invisalign', 'Veneers', 'Implant', 'Whitening', 'Check-up plan'])} — ${c.name.split(' ')[0]}` : `${rng.pick(['6.6kW system', '10kW + battery', 'Powerwall', 'EV charger', 'Commercial 60kW'])} — ${c.name.split(' ')[1]}`, value: c.deal_value || rng.pick([690, 1450, 5490]), owner_id: c.owner_id ?? rng.pick(agentIds), expected_close: day(rng.int(3, 60)), position: i } satisfies Deal)
    })
    for (let i = 0; i < n(18); i++) {
      const c = rng.pick(contacts)
      d.tasks.push({ id: id(), workspace_id: W, created_at: ago(rng.int(60, 9000)), contact_id: c.id, title: rng.pick(['Call back about quote', 'Send treatment plan', 'Confirm health fund cover', 'Follow up after consult', 'Check payment plan approval', 'Send before/after photos']), due_at: ahead(rng.int(-2880, 7 * 1440)), done: rng.chance(0.3), assignee_id: rng.pick(agentIds) } satisfies Task)
      d.notes.push({ id: id(), workspace_id: W, created_at: ago(rng.int(60, 30000)), contact_id: c.id, body: rng.pick(['Prefers morning appointments.', 'Referred by a friend — offer referral discount.', 'Nervous patient, consider sleep dentistry.', 'Wants a written quote before deciding.', 'Spoke on the phone, very keen.']), author_id: rng.pick(agentIds) } satisfies Note)
    }

    // ─── Integrations, webhooks, keys ──────────────────────────────────────
    const integ: [string, Integration['status']][] = [['hubspot', 'connected'], ['google_calendar', 'connected'], ['slack', 'connected'], ['stripe', industry === 'dental' ? 'connected' : 'disconnected'], ['zapier', 'error'], ['calendly', 'disconnected']]
    integ.forEach(([provider, status]) => d.integrations.push({ id: id(), workspace_id: W, created_at: ago(100 * 1440), provider, status, config: provider === 'slack' ? { channel: '#leads' } : provider === 'hubspot' ? { portal_id: '4815162', sync_direction: 'two-way' } : {}, connected_at: status === 'disconnected' ? null : ago(100 * 1440), last_sync_at: status === 'connected' ? ago(rng.int(2, 90)) : null } satisfies Integration))
    d.webhooks.push({ id: id(), workspace_id: W, created_at: ago(50 * 1440), url: 'https://hooks.example.com.au/amarsocialchat/leads', events: ['contact.created', 'lead.submitted', 'conversation.handoff'], secret: 'whsec_' + rng.uuid().replace(/-/g, '').slice(0, 24), enabled: true, deliveries: Array.from({ length: 6 }, (_, i) => ({ id: id(), event: rng.pick(['contact.created', 'lead.submitted', 'conversation.handoff']), status: i === 2 ? 500 : 200, at: ago(i * 190 + 3), duration_ms: rng.int(80, 900) })) } satisfies Webhook)
    d.api_keys.push({ id: id(), workspace_id: W, created_at: ago(70 * 1440), name: 'Website form integration', prefix: 'asc_live_7Hk2', key_hash: 'sha256:' + rng.uuid().replace(/-/g, ''), scopes: ['contacts:write', 'conversations:read'], last_used_at: ago(42), revoked: false } satisfies ApiKey)

    // ─── Notifications, audit log, sessions ────────────────────────────────
    const notes: Omit<Notification, 'id' | 'workspace_id' | 'created_at'>[] = [
      { user_id: null, type: 'handoff', title: 'Conversation needs a human', body: 'AI confidence below threshold on an Instagram DM', link: '/inbox?filter=needs_human', read: false },
      { user_id: null, type: 'post_failed', title: 'A post failed to publish', body: 'TikTok access token revoked', link: '/publisher?status=failed', read: false },
      { user_id: null, type: 'ad_alert', title: 'CPL above target', body: alerts[1].message, link: '/ads', read: false },
      { user_id: null, type: 'lead', title: 'New ad lead', body: forms[0].name, link: '/ads/leads', read: true },
      { user_id: null, type: 'call', title: 'Missed call — AI called back', body: 'Appointment booked for 1:15pm', link: '/voice/calls', read: true },
      { user_id: owner.id, type: 'mention', title: 'Mark mentioned you', body: '@Habibur can you approve the Chatswood launch post?', link: '/publisher?status=pending_approval', read: false },
    ]
    notes.forEach((x, i) => d.notifications.push({ id: id(), workspace_id: W, created_at: ago(i * 47 + 4), ...x }))
    const auditActions: [string, string][] = [['member.invited', 'emily.chen@example.com'], ['channel.connected', 'Instagram: @harboursmile'], ['post.approved', 'Saturday hours announcement'], ['ai_agent.updated', 'Ava — Front Desk'], ['settings.updated', 'Business hours'], ['api_key.created', 'Website form integration'], ['campaign.paused', 'Kids CDBS Awareness'], ['user.login', 'Chrome on macOS'], ['contact.merged', '2 contacts'], ['role.changed', 'Jess Nguyen → Agent']]
    auditActions.forEach(([action, target], i) => d.audit_logs.push({ id: id(), workspace_id: W, created_at: ago(i * 311 + 12), actor_id: DEMO_USERS[i % 3].id, actor_name: DEMO_USERS[i % 3].name, action, target, meta: {}, ip: `203.${rng.int(0, 255)}.${rng.int(0, 255)}.${rng.int(1, 254)}` } satisfies AuditLog))
    d.user_sessions.push(
      { id: id(), workspace_id: W, created_at: ago(60), user_id: owner.id, device: 'Chrome on Windows 11', location: 'Sydney, NSW', ip: '203.12.44.10', last_active_at: ago(1), current: true } satisfies UserSession,
      { id: id(), workspace_id: W, created_at: ago(3000), user_id: owner.id, device: 'Safari on iPhone', location: 'Sydney, NSW', ip: '1.144.20.8', last_active_at: ago(240), current: false },
      { id: id(), workspace_id: W, created_at: ago(9000), user_id: owner.id, device: 'Firefox on macOS', location: 'Melbourne, VIC', ip: '49.180.3.77', last_active_at: ago(4000), current: false },
    )
    d.report_schedules.push({ id: id(), workspace_id: W, created_at: ago(30 * 1440), name: 'Weekly client summary', tab: 'overview', frequency: 'weekly', recipients: ['owner@amarsocialchat.demo', 'emily.chen@example.com'], next_run_at: ahead(2 * 1440), enabled: true } satisfies ReportSchedule)
    for (const u of DEMO_USERS) {
      d.notification_prefs.push({ id: id(), workspace_id: W, created_at: ago(100 * 1440), user_id: u.id, prefs: Object.fromEntries(['new_message', 'handoff', 'mention', 'post_failed', 'ad_alert', 'new_lead', 'call_missed', 'weekly_report'].map((k) => [k, { in_app: true, email: ['handoff', 'post_failed', 'weekly_report'].includes(k), slack: ['handoff', 'new_lead'].includes(k), push: ['handoff', 'mention'].includes(k) }])) } satisfies NotificationPrefs)
    }

    // ─── Billing ───────────────────────────────────────────────────────────
    const plan = industry === 'dental' ? 'pro' : 'growth'
    d.subscriptions.push({ id: id(), workspace_id: W, created_at: ago(300 * 1440), plan, status: 'active', interval: 'month', seats: 6, current_period_end: ahead(12 * 1440), stripe_customer_id: 'cus_' + rng.uuid().slice(0, 14) } satisfies Subscription)
    const period = base.toISOString().slice(0, 7)
    const usage: [UsageRecord['metric'], number][] = [['channels', channels.filter((c) => c.status !== 'disconnected').length], ['seats', 6], ['ai_conversations', industry === 'dental' ? 1840 : 620], ['voice_minutes', industry === 'dental' ? 412 : 96], ['scheduled_posts', d.posts.filter((p) => p.workspace_id === W && p.status === 'scheduled').length + 40]]
    usage.forEach(([metric, quantity]) => d.usage_records.push({ id: id(), workspace_id: W, created_at: ago(60), metric, period, quantity } satisfies UsageRecord))
    for (let m = 1; m <= 6; m++) {
      const dt = new Date(T)
      dt.setMonth(dt.getMonth() - m, 1)
      d.invoices.push({ id: id(), workspace_id: W, created_at: dt.toISOString(), number: `INV-${industry === 'dental' ? 'HS' : 'CS'}-${String(1040 - m)}`, amount: plan === 'pro' ? 299 : 149, currency: 'AUD', status: 'paid', issued_at: dt.toISOString(), period_label: dt.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' }) } satisfies Invoice)
    }
  }
  return d
}
