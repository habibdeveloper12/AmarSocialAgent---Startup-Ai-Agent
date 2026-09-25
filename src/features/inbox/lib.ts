// Inbox helpers: list filters, approved templates, snooze presets, small formatting utilities.

import { useEffect, useState } from 'react'
import { f, type Filter } from '@shared/db.ts'
import type { ChannelType } from '@shared/channels.ts'
import type { Conversation } from '@shared/types.ts'

export type InboxView = 'all' | 'unassigned' | 'mine' | 'bot' | 'needs_human' | 'closed'

export const VIEWS: { value: InboxView; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'unassigned', label: 'Unassigned' },
  { value: 'mine', label: 'Mine' },
  { value: 'bot', label: 'Bot' },
  { value: 'needs_human', label: 'Needs human' },
  { value: 'closed', label: 'Closed' },
]

/** Client-side predicate (used for tab counts). Mirrors viewFilters below. */
export function matchesView(c: Conversation, view: InboxView, me: string | null): boolean {
  const notClosed = c.status !== 'closed'
  switch (view) {
    case 'all': return notClosed
    case 'unassigned': return notClosed && c.assignee_id == null && c.handled_by === 'human'
    case 'mine': return notClosed && c.assignee_id === me
    case 'bot': return notClosed && c.handled_by === 'bot'
    case 'needs_human': return notClosed && c.needs_human
    case 'closed': return c.status === 'closed'
  }
}

/** Server-side filters for the infinite list. */
export function viewFilters(view: InboxView, me: string | null): Filter[] {
  const notClosed = f.neq('status', 'closed')
  switch (view) {
    case 'all': return [notClosed]
    case 'unassigned': return [notClosed, f.is('assignee_id', null), f.eq('handled_by', 'human')]
    case 'mine': return [notClosed, f.eq('assignee_id', me)]
    case 'bot': return [notClosed, f.eq('handled_by', 'bot')]
    case 'needs_human': return [notClosed, f.eq('needs_human', true)]
    case 'closed': return [f.eq('status', 'closed')]
  }
}

export const PRIORITIES: { value: Conversation['priority']; label: string; className: string }[] = [
  { value: 'urgent', label: 'Urgent', className: 'text-danger' },
  { value: 'high', label: 'High', className: 'text-primary' },
  { value: 'normal', label: 'Normal', className: 'text-muted-foreground' },
  { value: 'low', label: 'Low', className: 'text-muted-foreground' },
]

export function snoozePresets(now = new Date()): { label: string; hint: string; until: Date }[] {
  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  tomorrow.setHours(9, 0, 0, 0)
  const nextWeek = new Date(now)
  nextWeek.setDate(now.getDate() + ((8 - now.getDay()) % 7 || 7))
  nextWeek.setHours(9, 0, 0, 0)
  return [
    { label: '1 hour', hint: 'Later today', until: new Date(now.getTime() + 36e5) },
    { label: '3 hours', hint: 'This afternoon', until: new Date(now.getTime() + 3 * 36e5) },
    { label: 'Tomorrow', hint: '9:00 am', until: tomorrow },
    { label: 'Next week', hint: 'Monday 9:00 am', until: nextWeek },
  ]
}

export interface MessageTemplate {
  name: string
  label: string
  category: 'Utility' | 'Marketing'
  body: (vars: { first: string; business: string; agent: string }) => string
}

/** Pre-approved WhatsApp/Meta message templates (template names match the provider’s registry). */
export const TEMPLATES: MessageTemplate[] = [
  {
    name: 'follow_up_general',
    label: 'Follow-up',
    category: 'Utility',
    body: (v) => `Hi ${v.first}, it’s ${v.agent} from ${v.business}. Just following up on your recent enquiry — are you still interested? Reply YES and we’ll pick up where we left off.`,
  },
  {
    name: 'appointment_reminder',
    label: 'Appointment reminder',
    category: 'Utility',
    body: (v) => `Hi ${v.first}, this is a friendly reminder about your upcoming appointment with ${v.business}. Reply 1 to confirm or 2 if you need to reschedule.`,
  },
  {
    name: 'quote_ready',
    label: 'Quote ready',
    category: 'Utility',
    body: (v) => `Hi ${v.first}, your quote from ${v.business} is ready. Reply to this message and we’ll send it through with a few available times to chat.`,
  },
  {
    name: 'missed_you',
    label: 'Sorry we missed you',
    category: 'Marketing',
    body: (v) => `Hi ${v.first}, sorry we missed your message! ${v.business} would love to help — reply here any time and a team member will get back to you.`,
  },
]

export function firstName(name: string | null | undefined) {
  return (name ?? 'there').split(/\s+/)[0] || 'there'
}

export function hoursLabel(h: number) {
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`
  const whole = Math.floor(h)
  const mins = Math.round((h - whole) * 60)
  return mins ? `${whole}h ${mins}m` : `${whole}h`
}

export function isSameDay(a: string, b: string) {
  return new Date(a).toDateString() === new Date(b).toDateString()
}

export function dayLabel(iso: string) {
  const d = new Date(iso)
  const today = new Date()
  const y = new Date()
  y.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === y.toDateString()) return 'Yesterday'
  return d.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' })
}

export type Layout = 'mobile' | 'tablet' | 'desktop'

export function useLayout(): Layout {
  const get = (): Layout => (typeof window === 'undefined' ? 'desktop' : window.innerWidth >= 1280 ? 'desktop' : window.innerWidth >= 768 ? 'tablet' : 'mobile')
  const [layout, setLayout] = useState<Layout>(get)
  useEffect(() => {
    const on = () => setLayout(get())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return layout
}

/** Re-render every `ms` (for countdowns and relative times). */
export function useNow(ms = 60000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

export const channelFilterKey = (types: ChannelType[]) => [...types].sort().join(',')
