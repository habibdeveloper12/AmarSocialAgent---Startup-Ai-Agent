import { BadgeDollarSign, CircleHelp, FileText, Globe, MapPin, PenLine, Wrench, type LucideIcon } from 'lucide-react'
import type { AiAgent, FlowEdge, FlowNode, KnowledgeType } from '@shared/types.ts'

export const KNOWLEDGE_TYPES: Record<KnowledgeType, { label: string; plural: string; icon: LucideIcon; tile: string }> = {
  faq: { label: 'FAQ', plural: 'FAQs', icon: CircleHelp, tile: 'bg-accent-soft' },
  document: { label: 'Document', plural: 'Documents', icon: FileText, tile: 'bg-chart-4/15' },
  url: { label: 'Website', plural: 'Websites', icon: Globe, tile: 'bg-success-soft' },
  service: { label: 'Service', plural: 'Services', icon: Wrench, tile: 'bg-primary-soft' },
  pricing: { label: 'Pricing', plural: 'Pricing', icon: BadgeDollarSign, tile: 'bg-warning-soft' },
  area: { label: 'Service area', plural: 'Service areas', icon: MapPin, tile: 'bg-accent-soft' },
  correction: { label: 'Correction', plural: 'Corrections', icon: PenLine, tile: 'bg-danger-soft' },
}

export const AGENT_EMOJIS = ['🤖', '🦷', '😁', '✨', '🌞', '⚡', '🔋', '🏠', '💬', '🧠', '🎯', '💼', '🛎️', '📅', '🩺', '🌿', '🐨', '🦘', '🌊', '🏄', '☕', '🍀', '🚀', '💡', '🧑‍⚕️', '👩‍💼', '🧑‍🔧', '👋', '💖', '⭐', '🔥', '🎉']

export const LANGUAGES = ['English (Australia)', 'English', 'Bengali', 'Hindi', 'Mandarin', 'Vietnamese', 'Arabic', 'Spanish', 'Greek', 'Italian'].map((l) => ({ value: l, label: l }))

export function toneLabel(tone: number) {
  return tone < 20 ? 'Very formal' : tone < 40 ? 'Formal' : tone <= 60 ? 'Balanced' : tone <= 80 ? 'Friendly' : 'Very friendly'
}

/** Live example sentence for the tone slider. */
export function toneExample(tone: number, business = 'our clinic') {
  if (tone < 20) return `Good afternoon. Thank you for contacting ${business}. How may I assist you today?`
  if (tone < 40) return `Hello, and thank you for getting in touch with ${business}. How can I help?`
  if (tone <= 60) return `Hi there, thanks for reaching out to ${business}. What can I help you with?`
  if (tone <= 80) return `Hey! Thanks so much for messaging ${business} — what can I do for you? 😊`
  return `Hiya! 👋 So lovely to hear from you! What can we help you with today? 🎉`
}

export const DEFAULT_HANDOFF: AiAgent['handoff'] = {
  confidence_threshold: 0.55,
  keywords: ['complaint', 'refund'],
  on_request: true,
  business_hours: 'never',
  lead_score_threshold: null,
  route_to: { type: 'round_robin', id: null },
  holding_message: 'Thanks for your patience — I’m bringing in a member of our team who’ll reply shortly.',
}

export type AgentTemplate = 'sales' | 'support' | 'blank'

export const TEMPLATES: { value: AgentTemplate; label: string; description: string }[] = [
  { value: 'sales', label: 'Sales & bookings', description: 'Greets, offers quick replies, books meetings and answers questions.' },
  { value: 'support', label: 'Customer support', description: 'Answers from the knowledge base and hands off tricky issues.' },
  { value: 'blank', label: 'Start from scratch', description: 'Just a start step and an AI answer.' },
]

const n = (id: string, type: string, x: number, y: number, data: Record<string, any>): FlowNode => ({ id, type, position: { x, y }, data })
const e = (s: string, t: string, h?: string, label?: string): FlowEdge => ({ id: `e-${s}-${t}-${h ?? ''}`, source: s, target: t, sourceHandle: h ?? null, ...(label ? { label } : {}) })

export function starterFlow(template: AgentTemplate, greeting: string, team: string): { nodes: FlowNode[]; edges: FlowEdge[] } {
  if (template === 'blank') {
    return { nodes: [n('start', 'start', 0, 120, { label: 'Conversation starts' }), n('ai', 'ai_answer', 300, 120, { label: 'Answer from knowledge base' })], edges: [e('start', 'ai')] }
  }
  if (template === 'support') {
    return {
      nodes: [
        n('start', 'start', 0, 160, { label: 'Conversation starts' }),
        n('urgent', 'condition', 280, 160, { label: 'Urgent issue?', field: 'message', operator: 'contains', value: 'urgent, broken, not working, complaint' }),
        n('tag', 'tag_contact', 580, 40, { tag: 'urgent' }),
        n('hand', 'handoff', 860, 40, { team, message: 'Sorry about that — I’m getting someone from our team to help right away.' }),
        n('ai', 'ai_answer', 580, 300, { label: 'Answer from knowledge base', fallback: 'Let me check with the team.' }),
      ],
      edges: [e('start', 'urgent'), e('urgent', 'tag', 'yes', 'Yes'), e('tag', 'hand'), e('urgent', 'ai', 'no', 'No')],
    }
  }
  return {
    nodes: [
      n('start', 'start', 0, 180, { label: 'Conversation starts' }),
      n('hello', 'message', 280, 180, { text: greeting }),
      n('menu', 'buttons', 560, 180, { text: 'What can I help you with today?', options: ['Book an appointment', 'Pricing', 'Ask a question', 'Talk to a person'] }),
      n('name', 'question', 880, 20, { text: 'Great! What’s your name?', property: 'name' }),
      n('meet', 'book_meeting', 1160, 20, { text: 'Lovely to meet you! Pick a time that suits here:', link: 'https://cal.amarsocial.chat/book', duration: 30 }),
      n('end', 'end', 1440, 20, { text: 'See you soon! 😊' }),
      n('ai', 'ai_answer', 880, 240, { label: 'Answer from knowledge base', fallback: 'Let me check with the team.' }),
      n('hand', 'handoff', 880, 420, { team, message: 'No worries — a member of our team will jump in shortly.' }),
    ],
    edges: [
      e('start', 'hello'), e('hello', 'menu'), e('menu', 'name', 'opt-0', 'Book an appointment'), e('menu', 'ai', 'opt-1', 'Pricing'), e('menu', 'ai', 'opt-2', 'Ask a question'),
      e('menu', 'hand', 'opt-3', 'Talk to a person'), e('name', 'meet'), e('meet', 'end'), e('ai', 'meet'),
    ],
  }
}

export function newAgentRow(input: { name: string; avatar: string; template: AgentTemplate; language: string; tone: number; businessName: string; teamId: string | null }): Partial<AiAgent> {
  const support = input.template === 'support'
  return {
    name: input.name,
    avatar: input.avatar,
    personality: support ? 'Patient, clear and reassuring' : 'Warm, helpful and proactive',
    tone: input.tone,
    language: input.language,
    greeting: `Hi! I’m ${input.name.split(/[\s—-]/)[0]}, the virtual assistant for ${input.businessName}. How can I help today?`,
    instructions: support
      ? 'Answer questions using the knowledge base. If the customer is upset or the issue is urgent, hand off to the team.'
      : 'Help people book, answer questions about services and prices, and capture their details. Never invent prices or availability.',
    status: 'draft',
    channel_ids: [],
    handoff: { ...DEFAULT_HANDOFF, route_to: input.teamId ? { type: 'team', id: input.teamId } : DEFAULT_HANDOFF.route_to },
    qualification: {
      questions: [
        { id: 'q1', question: 'What are you interested in?', property: 'interest', weight: 40, qualifying_answers: [] },
        { id: 'q2', question: 'When are you hoping to get started?', property: 'timeline', weight: 40, qualifying_answers: ['now', 'asap', 'this month', 'soon'] },
      ],
      qualified_threshold: 60,
      qualified_outcome: 'Book a consultation and notify sales',
      unqualified_outcome: 'Add to the nurture sequence',
    },
    stats: { conversations: 0, resolution_rate: 0, handoff_rate: 0, csat: 0, qualified_leads: 0 },
    last_trained_at: null,
  }
}
