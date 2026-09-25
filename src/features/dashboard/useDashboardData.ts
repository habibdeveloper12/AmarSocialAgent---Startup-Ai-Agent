// Dashboard data: pulls the rows the overview needs and derives KPIs, chart series and attention items.

import { useMemo } from 'react'
import { f } from '@shared/db.ts'
import type { ChannelType } from '@shared/channels.ts'
import type { Message } from '@shared/types.ts'
import { useList } from '@/data/hooks'
import { useWorkspace } from '@/app/session'

const DAY = 864e5
/** ISO date (UTC) used by the daily metric tables, matching the server convention. */
export const isoDay = (offsetDays = 0, now = Date.now()) => new Date(now + offsetDays * DAY).toISOString().slice(0, 10)

function startOfLocalDay(d = new Date()) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x.getTime()
}

/** Relative change, or null when there is no baseline to compare against. */
export function delta(current: number, previous: number): number | null {
  if (!previous) return null
  return (current - previous) / previous
}

/** Average minutes from a contact's message to the next reply (AI or human) in the same conversation. */
function responseTimes(messages: Message[], from: number, to: number): number[] {
  const byConv = new Map<string, Message[]>()
  for (const m of messages) {
    if (m.kind === 'note' || m.sender_type === 'system') continue
    const list = byConv.get(m.conversation_id)
    if (list) list.push(m)
    else byConv.set(m.conversation_id, [m])
  }
  const out: number[] = []
  for (const list of byConv.values()) {
    list.sort((a, b) => a.created_at.localeCompare(b.created_at))
    let waitingSince: number | null = null
    for (const m of list) {
      const t = new Date(m.created_at).getTime()
      if (m.direction === 'inbound') {
        if (waitingSince == null) waitingSince = t
      } else if (waitingSince != null) {
        if (waitingSince >= from && waitingSince < to) out.push((t - waitingSince) / 60000)
        waitingSince = null
      }
    }
  }
  return out
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null)

export function useDashboardData() {
  const { workspaceId } = useWorkspace()
  // Stable per mount: keeps query keys constant so the cache is reused while the page is open.
  const now = useMemo(() => Date.now(), [])
  const since14 = new Date(now - 14 * DAY).toISOString()
  const since2 = new Date(startOfLocalDay() - DAY).toISOString()

  const conversations = useList('conversations', { order: [{ column: 'last_message_at', ascending: false }] })
  const messages = useList('messages', { filters: [f.gte('created_at', since14)] }, { key: ['dashboard', 'recent', workspaceId] })
  const posts = useList('posts', { filters: [f.in('status', ['scheduled', 'failed'])] })
  const calls = useList('calls', { filters: [f.gte('started_at', since2)] }, { key: ['dashboard', 'recent', workspaceId] })
  const adMetrics = useList('ad_metrics_daily', { filters: [f.gte('date', isoDay(-30, now))] }, { key: ['dashboard', workspaceId] })
  const leads = useList('lead_submissions', { filters: [f.gte('created_at', since14)] }, { key: ['dashboard', 'recent', workspaceId] })
  const channelMetrics = useList('channel_metrics_daily', { filters: [f.gte('date', isoDay(-30, now))] }, { key: ['dashboard', workspaceId] })
  const channels = useList('channels')
  const campaigns = useList('ad_campaigns')
  const ads = useList('ads', { filters: [f.eq('status', 'rejected')] })
  const alerts = useList('ad_alerts', { filters: [f.eq('resolved', false)], order: [{ column: 'created_at', ascending: false }] })
  const notifications = useList('notifications', { order: [{ column: 'created_at', ascending: false }], limit: 12 })
  const audit = useList('audit_logs', { order: [{ column: 'created_at', ascending: false }], limit: 12 })

  const convs = conversations.data
  const msgs = messages.data

  const kpis = useMemo(() => {
    if (!convs || !msgs || !posts.data || !calls.data || !adMetrics.data || !leads.data) return null
    const t = Date.now()
    const inWindow = (iso: string, from: number, to: number) => {
      const x = new Date(iso).getTime()
      return x >= from && x < to
    }
    const inbound = msgs.filter((m) => m.direction === 'inbound')
    const newMessages = inbound.filter((m) => inWindow(m.created_at, t - DAY, t + 60000)).length
    const newMessagesPrev = inbound.filter((m) => inWindow(m.created_at, t - 2 * DAY, t - DAY)).length

    const unanswered = convs.filter((c) => c.status === 'open' && (c.unread_count > 0 || c.needs_human))
    const needsHuman = unanswered.filter((c) => c.needs_human).length

    const rt = avg(responseTimes(msgs, t - 7 * DAY, t))
    const rtPrev = avg(responseTimes(msgs, t - 14 * DAY, t - 7 * DAY))

    const scheduled = posts.data.filter((p) => p.status === 'scheduled' && p.scheduled_at && new Date(p.scheduled_at).getTime() >= t)
    const nextPost = scheduled.map((p) => p.scheduled_at!).sort()[0] ?? null

    const aiConvIds = (from: number, to: number) => {
      const ids = new Set<string>()
      for (const m of msgs) if (m.sender_type === 'ai' && inWindow(m.created_at, from, to)) ids.add(m.conversation_id)
      for (const c of convs) if (c.handled_by === 'bot' && inWindow(c.last_message_at, from, to)) ids.add(c.id)
      return ids.size
    }
    const aiHandled = aiConvIds(t - 7 * DAY, t + 60000)
    const aiHandledPrev = aiConvIds(t - 14 * DAY, t - 7 * DAY)

    const today0 = startOfLocalDay()
    const callsToday = calls.data.filter((c) => new Date(c.started_at).getTime() >= today0).length
    const callsYesterday = calls.data.filter((c) => inWindow(c.started_at, today0 - DAY, today0)).length

    const today = isoDay(0, t)
    const yesterday = isoDay(-1, t)
    const spendOn = (d: string) => adMetrics.data!.filter((m) => m.date === d).reduce((s, m) => s + m.spend, 0)
    const spendToday = spendOn(today)
    const spendYesterday = spendOn(yesterday)

    const weekAgo = isoDay(-7, t)
    const twoWeeksAgo = isoDay(-14, t)
    const adLeads = (fromDate: string, toDate: string) => adMetrics.data!.filter((m) => m.date > fromDate && m.date <= toDate).reduce((s, m) => s + m.leads, 0)
    const formLeads = (from: number, to: number) => leads.data!.filter((l) => inWindow(l.created_at, from, to)).length
    const leadsWeek = formLeads(t - 7 * DAY, t + 60000) + adLeads(weekAgo, today)
    const leadsPrev = formLeads(t - 14 * DAY, t - 7 * DAY) + adLeads(twoWeeksAgo, weekAgo)

    return {
      newMessages, newMessagesDelta: delta(newMessages, newMessagesPrev),
      unanswered: unanswered.length, needsHuman,
      responseMinutes: rt, responseDelta: rt != null && rtPrev != null ? delta(rt, rtPrev) : null,
      scheduled: scheduled.length, nextPost,
      aiHandled, aiHandledDelta: delta(aiHandled, aiHandledPrev),
      callsToday, callsDelta: delta(callsToday, callsYesterday),
      spendToday, spendDelta: delta(spendToday, spendYesterday),
      leadsWeek, leadsDelta: delta(leadsWeek, leadsPrev),
    }
  }, [convs, msgs, posts.data, calls.data, adMetrics.data, leads.data])

  /** Inbound vs outbound messages per channel type, last 7 days. */
  const messagesByChannel = useMemo(() => {
    if (!convs || !msgs) return null
    const typeOf = new Map(convs.map((c) => [c.id, c.channel_type]))
    const from = Date.now() - 7 * DAY
    const acc = new Map<ChannelType, { inbound: number; outbound: number }>()
    for (const m of msgs) {
      if (m.kind === 'note' || new Date(m.created_at).getTime() < from) continue
      const type = typeOf.get(m.conversation_id)
      if (!type) continue
      const row = acc.get(type) ?? { inbound: 0, outbound: 0 }
      row[m.direction]++
      acc.set(type, row)
    }
    return [...acc.entries()].map(([type, v]) => ({ type, ...v, total: v.inbound + v.outbound })).sort((a, b) => b.total - a.total)
  }, [convs, msgs])

  /** Daily totals across all channels, last 30 days. */
  const engagementSeries = useMemo(() => {
    if (!channelMetrics.data) return null
    const byDate = new Map<string, { date: string; engagement: number; reach: number; impressions: number }>()
    for (const m of channelMetrics.data) {
      const row = byDate.get(m.date) ?? { date: m.date, engagement: 0, reach: 0, impressions: 0 }
      row.engagement += m.engagement
      row.reach += m.reach
      row.impressions += m.impressions
      byDate.set(m.date, row)
    }
    return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
  }, [channelMetrics.data])

  /** Daily ad spend and leads, last 14 days (zero-filled so both small charts share an x-axis). */
  const adSeries = useMemo(() => {
    if (!adMetrics.data) return null
    return Array.from({ length: 14 }, (_, i) => {
      const date = isoDay(i - 13, now)
      const rows = adMetrics.data!.filter((m) => m.date === date)
      return { date, spend: Math.round(rows.reduce((s, m) => s + m.spend, 0) * 100) / 100, leads: rows.reduce((s, m) => s + m.leads, 0) }
    })
  }, [adMetrics.data, now])

  return {
    kpis, messagesByChannel, engagementSeries, adSeries,
    conversations, posts, channels, campaigns, ads, alerts, notifications, audit, calls,
    error: conversations.error ?? messages.error ?? null,
    refetch: () => { conversations.refetch(); messages.refetch() },
  }
}

export type DashboardData = ReturnType<typeof useDashboardData>
