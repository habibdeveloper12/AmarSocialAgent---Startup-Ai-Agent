// Shared constants and helpers for the AI voice call agent module.

import { CalendarCheck, CircleSlash, Clock, Frown, Meh, PhoneForwarded, PhoneMissed, Smile, Sparkles, ThumbsUp, Voicemail, type LucideIcon } from 'lucide-react'
import type { Call, CallCampaign, CallOutcome, Contact, FlowEdge, FlowNode, PhoneNumber, VoiceAgent } from '@shared/types.ts'

export interface VoiceOption {
  id: string
  name: string
  gender: 'female' | 'male'
  accent: string
  description: string
  /** Pitch used for the browser speech preview. */
  pitch: number
}

export const VOICES: VoiceOption[] = [
  { id: 'aria-au', name: 'Aria', gender: 'female', accent: 'Australian', description: 'Warm, calm receptionist', pitch: 1.05 },
  { id: 'jack-au', name: 'Jack', gender: 'male', accent: 'Australian', description: 'Friendly, upbeat and direct', pitch: 0.95 },
  { id: 'matilda-au', name: 'Matilda', gender: 'female', accent: 'Australian', description: 'Bright and energetic', pitch: 1.15 },
  { id: 'oliver-gb', name: 'Oliver', gender: 'male', accent: 'British', description: 'Polished and professional', pitch: 0.9 },
  { id: 'isla-nz', name: 'Isla', gender: 'female', accent: 'New Zealand', description: 'Relaxed and reassuring', pitch: 1 },
  { id: 'ethan-us', name: 'Ethan', gender: 'male', accent: 'American', description: 'Confident sales voice', pitch: 0.92 },
  { id: 'priya-in', name: 'Priya', gender: 'female', accent: 'Indian', description: 'Clear and patient', pitch: 1.08 },
]

export const voiceById = (id: string | null | undefined) => VOICES.find((v) => v.id === id)

export const LANGUAGES = ['English', 'Mandarin', 'Cantonese', 'Vietnamese', 'Arabic', 'Hindi', 'Bengali', 'Greek', 'Italian', 'Spanish'].map((l) => ({ value: l, label: l }))
export const ACCENTS = ['Australian', 'British', 'New Zealand', 'American', 'Irish', 'Indian'].map((a) => ({ value: a, label: a }))

const LANG_TAG: Record<string, string> = {
  Mandarin: 'zh-CN', Cantonese: 'zh-HK', Vietnamese: 'vi-VN', Arabic: 'ar-SA', Hindi: 'hi-IN', Bengali: 'bn-IN', Greek: 'el-GR', Italian: 'it-IT', Spanish: 'es-ES',
}
const ACCENT_TAG: Record<string, string> = { Australian: 'en-AU', British: 'en-GB', 'New Zealand': 'en-NZ', American: 'en-US', Irish: 'en-IE', Indian: 'en-IN' }

/** BCP-47 tag for the browser speech preview. */
export function langTag(language: string, accent: string) {
  return language === 'English' ? (ACCENT_TAG[accent] ?? 'en-AU') : (LANG_TAG[language] ?? 'en-AU')
}

export const USE_CASES: { key: keyof VoiceAgent['use_cases']; label: string; description: string }[] = [
  { key: 'inbound', label: 'Answer inbound calls', description: 'Pick up calls to your assigned numbers, 24/7 or after hours.' },
  { key: 'missed_call_callback', label: 'Missed-call callback', description: 'Call back anyone your team missed within two minutes.' },
  { key: 'speed_to_lead', label: 'Speed to lead', description: 'Ring new ad and form leads within 60 seconds of them enquiring.' },
  { key: 'outbound', label: 'Outbound campaigns', description: 'Work through call lists for reminders, reactivation and follow-ups.' },
]

export const USE_CASE_LABEL: Record<Call['use_case'], string> = {
  inbound: 'Inbound', missed_call_callback: 'Missed-call callback', speed_to_lead: 'Speed to lead', outbound: 'Outbound campaign', manual: 'Manual (softphone)',
}

export const OUTCOMES: Record<CallOutcome, { label: string; icon: LucideIcon; variant: 'success' | 'info' | 'warning' | 'muted' | 'danger' | 'primary' }> = {
  booked: { label: 'Booked', icon: CalendarCheck, variant: 'success' },
  qualified: { label: 'Qualified', icon: Sparkles, variant: 'primary' },
  resolved: { label: 'Resolved', icon: ThumbsUp, variant: 'info' },
  callback: { label: 'Callback', icon: Clock, variant: 'warning' },
  transferred: { label: 'Transferred', icon: PhoneForwarded, variant: 'info' },
  voicemail: { label: 'Voicemail', icon: Voicemail, variant: 'muted' },
  not_interested: { label: 'Not interested', icon: CircleSlash, variant: 'muted' },
  no_answer: { label: 'No answer', icon: PhoneMissed, variant: 'danger' },
}

export const SENTIMENT: Record<NonNullable<Call['sentiment']>, { label: string; icon: LucideIcon; className: string }> = {
  positive: { label: 'Positive', icon: Smile, className: 'text-success' },
  neutral: { label: 'Neutral', icon: Meh, className: 'text-muted-foreground' },
  negative: { label: 'Negative', icon: Frown, className: 'text-danger' },
}

export const TYPE_LABEL: Record<PhoneNumber['type'], string> = { local: 'Local', mobile: 'Mobile', toll_free: 'Toll-free' }
export const AFTER_HOURS_LABEL: Record<PhoneNumber['after_hours'], string> = { voicemail: 'Take a voicemail', ai: 'AI agent answers', forward: 'Forward to a mobile' }

export const RETRY_INTERVALS = [
  { value: '30', label: '30 minutes' }, { value: '60', label: '1 hour' }, { value: '120', label: '2 hours' },
  { value: '240', label: '4 hours' }, { value: '1440', label: 'Next day' },
]
export const intervalLabel = (min: number) => RETRY_INTERVALS.find((i) => i.value === String(min))?.label.toLowerCase() ?? `${min} minutes`

export const DAYS = [
  { value: 1, short: 'Mon' }, { value: 2, short: 'Tue' }, { value: 3, short: 'Wed' }, { value: 4, short: 'Thu' },
  { value: 5, short: 'Fri' }, { value: 6, short: 'Sat' }, { value: 0, short: 'Sun' },
]

/** Voice minutes are billed per second at this rate (AUD). */
export const COST_PER_SEC = 0.0025

export const callCost = (sec: number) => Math.round(sec * COST_PER_SEC * 100) / 100

export const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`

export const campaignProgress = (c: CallCampaign) => (c.stats.total ? Math.round((c.stats.called / c.stats.total) * 100) : 0)

const n = (id: string, type: string, x: number, y: number, data: Record<string, any>): FlowNode => ({ id, type, position: { x, y }, data })
const e = (s: string, t: string, h?: string, label?: string): FlowEdge => ({ id: `e-${s}-${t}-${h ?? ''}`, source: s, target: t, sourceHandle: h ?? null, ...(label ? { label } : {}) })

/** Default call flow for a new voice agent. */
export function starterVoiceFlow(greeting: string): { nodes: FlowNode[]; edges: FlowEdge[] } {
  return {
    nodes: [
      n('greet', 'greeting', 0, 160, { text: greeting }),
      n('ai', 'ai_conversation', 280, 160, { goal: 'Answer questions and offer a booking', max_turns: 12 }),
      n('book', 'book_appointment', 580, 60, { calendar: 'Main calendar', duration: 30 }),
      n('sms', 'send_sms', 860, 60, { text: 'You’re booked in! Reply C to confirm.' }),
      n('vm', 'voicemail', 580, 300, { text: 'Sorry we missed you — please leave your name and number after the tone.' }),
      n('end', 'end_call', 1140, 160, { text: 'Thanks for calling — have a lovely day!' }),
    ],
    edges: [e('greet', 'ai'), e('ai', 'book'), e('book', 'sms'), e('sms', 'end'), e('ai', 'vm', 'fallback', 'No answer'), e('vm', 'end')],
  }
}

export function newVoiceAgentRow(input: { name: string; voiceId: string; businessName: string; knowledgeAgentId: string | null }): Partial<VoiceAgent> {
  const voice = voiceById(input.voiceId)
  const first = input.name.split(/[\s—-]/)[0] || voice?.name || 'Ava'
  return {
    name: input.name,
    voice_id: input.voiceId,
    language: 'English',
    accent: voice?.accent ?? 'Australian',
    speed: 1,
    personality: 'Warm, clear and patient',
    greeting: `Hi, thanks for calling ${input.businessName}. This is ${first} — how can I help today?`,
    instructions: 'Answer questions from the knowledge base, book appointments and send an SMS confirmation. Transfer urgent or upset callers to the team. Never invent prices or availability.',
    knowledge_agent_id: input.knowledgeAgentId,
    status: 'draft',
    use_cases: { inbound: true, missed_call_callback: false, speed_to_lead: false, outbound: false },
  }
}

const norm = (p: string | null | undefined) => (p ?? '').replace(/[^\d+]/g, '')

/** Why a contact can't be called, or null when they can. */
export function ineligibleReason(c: Contact, dnc: string[]): string | null {
  if (c.do_not_call) return 'Do not call'
  if (!c.phone) return 'No phone number'
  if (dnc.some((d) => norm(d) && norm(d) === norm(c.phone))) return 'On your DNC list'
  return null
}
