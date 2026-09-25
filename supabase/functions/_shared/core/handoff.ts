// Evaluates an AI agent's handoff rules for one inbound message.

import type { BusinessHours, HandoffRules } from './types.ts'

export interface HandoffInput {
  message: string
  confidence: number
  leadScore: number
  now: Date
  businessHours: BusinessHours
  timezone: string
}

export interface HandoffDecision {
  handoff: boolean
  rule: 'confidence' | 'keyword' | 'human_request' | 'business_hours' | 'lead_score' | null
  reason: string | null
}

const HUMAN_REQUEST = /\b(human|real person|agent|someone real|speak to (a )?(person|someone|manager)|talk to (a )?(person|someone|human))\b/i

export function isWithinBusinessHours(hours: BusinessHours, timezone: string, now: Date): boolean {
  let day = now.getDay()
  let hhmm = now.toTimeString().slice(0, 5)
  try {
    const parts = new Intl.DateTimeFormat('en-AU', { timeZone: timezone, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(now)
    const wd = parts.find((p) => p.type === 'weekday')?.value ?? ''
    day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(wd.slice(0, 3))
    const h = parts.find((p) => p.type === 'hour')?.value ?? '00'
    const m = parts.find((p) => p.type === 'minute')?.value ?? '00'
    hhmm = `${h === '24' ? '00' : h}:${m}`
  } catch {
    // fall back to local time
  }
  const d = hours.days.find((x) => x.day === day)
  if (!d || !d.open) return false
  return hhmm >= d.start && hhmm < d.end
}

export function evaluateHandoff(rules: HandoffRules, input: HandoffInput): HandoffDecision {
  if (rules.on_request && HUMAN_REQUEST.test(input.message)) {
    return { handoff: true, rule: 'human_request', reason: 'Contact asked to speak with a person' }
  }
  const kw = rules.keywords.find((k) => k && input.message.toLowerCase().includes(k.toLowerCase()))
  if (kw) return { handoff: true, rule: 'keyword', reason: `Matched handoff keyword “${kw}”` }
  if (input.confidence < rules.confidence_threshold) {
    return {
      handoff: true,
      rule: 'confidence',
      reason: `AI confidence ${Math.round(input.confidence * 100)}% is below the ${Math.round(rules.confidence_threshold * 100)}% threshold`,
    }
  }
  if (rules.lead_score_threshold != null && input.leadScore >= rules.lead_score_threshold) {
    return { handoff: true, rule: 'lead_score', reason: `Lead score ${input.leadScore} reached the ${rules.lead_score_threshold} threshold` }
  }
  if (rules.business_hours !== 'never') {
    const open = isWithinBusinessHours(input.businessHours, input.timezone, input.now)
    if ((rules.business_hours === 'inside' && open) || (rules.business_hours === 'outside' && !open)) {
      return { handoff: true, rule: 'business_hours', reason: open ? 'Team is available during business hours' : 'Outside business hours' }
    }
  }
  return { handoff: false, rule: null, reason: null }
}
