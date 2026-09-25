// Billing data: subscription, invoices and usage. Meter counts come from live tables (channels,
// members, bot conversations + AI logs, call durations, scheduled posts); where the billing
// system has already recorded usage for a period (usage_records) the higher figure wins, so the
// meter never shows less than what will be billed.

import { useMemo, useState } from 'react'
import { f } from '@shared/db.ts'
import type { UsageMetric } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useList } from '@/data/hooks'
import { PLAN_BY_ID, type Limits } from './catalogue'

export const MONTHS_BACK = 6

const periodKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

function monthStarts(now: Date, count: number) {
  return Array.from({ length: count }, (_, i) => new Date(now.getFullYear(), now.getMonth() - (count - 1 - i), 1))
}

export interface Meter {
  metric: UsageMetric
  used: number
  limit: number
}

export interface MonthPoint {
  period: string
  label: string
  ai_conversations: number
  voice_minutes: number
  scheduled_posts: number
}

export function useSubscription() {
  const q = useList('subscriptions', { order: [{ column: 'created_at', ascending: false }], limit: 1 })
  return { ...q, subscription: q.data?.[0] ?? null }
}

export function useInvoices() {
  return useList('invoices', { order: [{ column: 'issued_at', ascending: false }] })
}

export function useUsage() {
  const { members } = useWorkspace()
  const { subscription, isLoading: subLoading, error: subError } = useSubscription()
  const [now] = useState(() => new Date())
  const months = useMemo(() => monthStarts(now, MONTHS_BACK), [now])
  const since = months[0].toISOString()

  const records = useList('usage_records')
  const channels = useList('channels')
  const botConvos = useList('conversations', { filters: [f.eq('handled_by', 'bot'), f.gte('last_message_at', since)] })
  const aiLogs = useList('ai_logs', { filters: [f.gte('created_at', since)] })
  const calls = useList('calls', { filters: [f.gte('started_at', since)] })
  const posts = useList('posts', { filters: [f.in('status', ['scheduled', 'published', 'failed']), f.gte('created_at', since)] })

  const loading = subLoading || records.isLoading || channels.isLoading || botConvos.isLoading || aiLogs.isLoading || calls.isLoading || posts.isLoading
  const error = subError ?? records.error ?? channels.error ?? botConvos.error ?? aiLogs.error ?? calls.error ?? posts.error

  const result = useMemo(() => {
    if (loading || !subscription) return null
    const plan = PLAN_BY_ID[subscription.plan]
    const limits: Limits = { ...plan.limits, seats: Math.max(plan.limits.seats, subscription.seats) }

    const recorded = new Map<string, number>()
    for (const r of records.data ?? []) recorded.set(`${r.period}|${r.metric}`, Math.max(recorded.get(`${r.period}|${r.metric}`) ?? 0, r.quantity))

    const series: MonthPoint[] = months.map((m) => {
      const key = periodKey(m)
      const inMonth = (iso: string | null | undefined) => !!iso && periodKey(new Date(iso)) === key
      const convoIds = new Set((botConvos.data ?? []).filter((c) => inMonth(c.last_message_at)).map((c) => c.id))
      for (const l of aiLogs.data ?? []) if (inMonth(l.created_at)) convoIds.add(l.conversation_id ?? l.id)
      const minutes = Math.round((calls.data ?? []).filter((c) => inMonth(c.started_at)).reduce((s, c) => s + c.duration_sec, 0) / 60)
      const scheduled = (posts.data ?? []).filter((p) => inMonth(p.scheduled_at ?? p.created_at)).length
      const pick = (metric: UsageMetric, live: number) => Math.max(live, recorded.get(`${key}|${metric}`) ?? 0)
      return {
        period: key,
        label: m.toLocaleDateString('en-AU', { month: 'short' }),
        ai_conversations: pick('ai_conversations', convoIds.size),
        voice_minutes: pick('voice_minutes', minutes),
        scheduled_posts: pick('scheduled_posts', scheduled),
      }
    })
    const current = series[series.length - 1]
    const liveChannels = (channels.data ?? []).filter((c) => c.status !== 'disconnected').length
    const liveSeats = members.filter((m) => m.status !== 'suspended').length
    const liveScheduled = (posts.data ?? []).filter((p) => p.status === 'scheduled').length

    const meters: Meter[] = [
      { metric: 'channels', used: liveChannels, limit: limits.channels },
      { metric: 'seats', used: liveSeats, limit: limits.seats },
      { metric: 'ai_conversations', used: current.ai_conversations, limit: limits.ai_conversations },
      { metric: 'voice_minutes', used: current.voice_minutes, limit: limits.voice_minutes },
      { metric: 'scheduled_posts', used: Math.max(liveScheduled, current.scheduled_posts), limit: limits.scheduled_posts },
    ]
    return { meters, series, limits, periodStart: months[months.length - 1] }
  }, [loading, subscription, records.data, months, botConvos.data, aiLogs.data, calls.data, posts.data, channels.data, members])

  return { data: result, loading, error, subscription }
}

export type MeterLevel = 'ok' | 'warning' | 'over'

export function meterLevel(used: number, limit: number): MeterLevel {
  if (!Number.isFinite(limit)) return 'ok'
  if (limit <= 0) return used > 0 ? 'over' : 'ok'
  const r = used / limit
  return r >= 1 ? 'over' : r >= 0.8 ? 'warning' : 'ok'
}
