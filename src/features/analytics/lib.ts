// Pure helpers for Analytics: date ranges (re-used from Ads), period bucketing, response times, CSV.

import { CHANNELS, type ChannelType } from '@shared/channels.ts'
import type { Message } from '@shared/types.ts'
import { fmt } from '@/lib/utils'
import { addDays, daysIn, inRange, rangeLength, type DateRange } from '../ads/lib'

export { addDays, dayLabel, daysIn, delta, inRange, presetRange, previousRange, rangeLabel, rangeLength, todayIso, toCsv, type DateRange } from '../ads/lib'

export const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0)
export const ratio = (n: number, d: number) => (d > 0 ? n / d : 0)
export const round = (n: number, dp = 0) => Math.round(n * 10 ** dp) / 10 ** dp

/** ISO timestamp lower bound for a range start (used for server-side filters). */
export const startIso = (date: string) => `${date}T00:00:00.000Z`

/** Count/sum values per day of the range, zero-filled. */
export function perDay<T>(items: T[], range: DateRange, dateOf: (x: T) => string | null | undefined, valueOf: (x: T) => number = () => 1) {
  const out = new Map(daysIn(range).map((d) => [d, 0]))
  for (const x of items) {
    const d = dateOf(x)?.slice(0, 10)
    if (!d || !out.has(d)) continue
    out.set(d, out.get(d)! + valueOf(x))
  }
  return out
}

/**
 * Build chart rows for the current range. When `prev` is supplied, each row also carries `__prev`:
 * the value for the matching day of the previous period (drawn as a dashed ghost line).
 */
export function trendRows(range: DateRange, series: Record<string, Map<string, number>>, prev?: Map<string, number>, dp = 0) {
  const len = rangeLength(range)
  return daysIn(range).map((date) => {
    const row: Record<string, number | string> = { date }
    for (const [k, m] of Object.entries(series)) row[k] = round(m.get(date) ?? 0, dp)
    if (prev) row.__prev = round(prev.get(addDays(date, -len)) ?? 0, dp)
    return row
  })
}

/** Average of values per day (for rates/durations), zero-filled with 0 where there is no data. */
export function avgPerDay<T>(items: T[], range: DateRange, dateOf: (x: T) => string, valueOf: (x: T) => number) {
  const sums = perDay(items, range, dateOf, valueOf)
  const counts = perDay(items, range, dateOf)
  const out = new Map<string, number>()
  for (const [d, s] of sums) out.set(d, counts.get(d) ? s / counts.get(d)! : 0)
  return out
}

export interface ResponseSample {
  conversationId: string
  /** When the contact started waiting */
  askedAt: string
  minutes: number
  responder: 'ai' | 'human'
  responderId: string | null
}

/** Minutes from a contact's message to the next AI/human reply in the same conversation. */
export function responseSamples(messages: Message[]): ResponseSample[] {
  const byConv = new Map<string, Message[]>()
  for (const m of messages) {
    if (m.kind === 'note' || m.sender_type === 'system') continue
    const list = byConv.get(m.conversation_id)
    if (list) list.push(m)
    else byConv.set(m.conversation_id, [m])
  }
  const out: ResponseSample[] = []
  for (const list of byConv.values()) {
    list.sort((a, b) => a.created_at.localeCompare(b.created_at))
    let waiting: Message | null = null
    for (const m of list) {
      if (m.direction === 'inbound') {
        waiting ??= m
      } else if (waiting && (m.sender_type === 'ai' || m.sender_type === 'human')) {
        out.push({
          conversationId: m.conversation_id,
          askedAt: waiting.created_at,
          minutes: Math.max(0, (new Date(m.created_at).getTime() - new Date(waiting.created_at).getTime()) / 60000),
          responder: m.sender_type,
          responderId: m.sender_id,
        })
        waiting = null
      }
    }
  }
  return out
}

export const within = <T,>(items: T[], range: DateRange, dateOf: (x: T) => string | null | undefined) =>
  items.filter((x) => {
    const d = dateOf(x)
    return !!d && inRange(d, range)
  })

/** "4m 12s" / "1h 5m" / "—" for minute values. */
export function minutesFmt(min: number | null | undefined) {
  if (min == null || !Number.isFinite(min) || min <= 0) return '—'
  return fmt.duration(Math.round(min * 60))
}

export const pct = (n: number) => fmt.percent(n, 1)
export const money = (n: number) => fmt.currency(n, 'AUD', 0)
export const money2 = (n: number) => fmt.currency(n, 'AUD', 2)

/** Title-case an id like `human_request` → "Human request". */
export const humanise = (s: string) => (s ? s[0].toUpperCase() + s.slice(1).replace(/_/g, ' ') : s)

/** Short, unique chart labels for channels: "Instagram", or "Facebook · Surry Hills" when a network repeats. */
export function channelLabels(channels: { id: string; type: ChannelType; name: string }[]) {
  const count = new Map<string, number>()
  for (const c of channels) count.set(c.type, (count.get(c.type) ?? 0) + 1)
  return new Map(channels.map((c) => {
    const short = CHANNELS[c.type].shortLabel
    return [c.id, (count.get(c.type) ?? 0) > 1 ? `${short} · ${c.name}` : short]
  }))
}

/**
 * Minutes a teammate took to pick up a conversation: from the latest customer message before the
 * teammate's first reply in that conversation (often after an AI handoff) to that reply.
 */
export function pickupSamples(messages: Message[]): ResponseSample[] {
  const byConv = new Map<string, Message[]>()
  for (const m of messages) {
    if (m.kind === 'note' || m.sender_type === 'system') continue
    const list = byConv.get(m.conversation_id)
    if (list) list.push(m)
    else byConv.set(m.conversation_id, [m])
  }
  const out: ResponseSample[] = []
  for (const list of byConv.values()) {
    list.sort((a, b) => a.created_at.localeCompare(b.created_at))
    let lastInbound: Message | null = null
    for (const m of list) {
      if (m.direction === 'inbound') lastInbound = m
      else if (m.sender_type === 'human') {
        if (lastInbound) {
          out.push({
            conversationId: m.conversation_id,
            askedAt: lastInbound.created_at,
            minutes: Math.max(0, (new Date(m.created_at).getTime() - new Date(lastInbound.created_at).getTime()) / 60000),
            responder: 'human',
            responderId: m.sender_id,
          })
        }
        break
      }
    }
  }
  return out
}
