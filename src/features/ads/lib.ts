// Pure helpers for Ads Manager and Analytics: date ranges, metric aggregation, platform ordering.

import type { AdPlatform } from '@shared/channels.ts'
import type { AdMetricDaily, AdStatus } from '@shared/types.ts'
import type { ChartColors } from '@/components/charts'
import { fmt } from '@/lib/utils'

// ─── Date ranges (dates are UTC `YYYY-MM-DD`, matching *_daily tables) ─────────
export interface DateRange {
  from: string
  to: string
}
export type RangePreset = 7 | 14 | 30 | 'custom'

const DAY = 864e5
export const isoDay = (d: Date) => d.toISOString().slice(0, 10)
export const todayIso = () => isoDay(new Date())
export const addDays = (date: string, n: number) => isoDay(new Date(new Date(`${date}T00:00:00Z`).getTime() + n * DAY))

export function presetRange(days: number): DateRange {
  const to = todayIso()
  return { from: addDays(to, -(days - 1)), to }
}

export function rangeLength(r: DateRange) {
  return Math.round((new Date(`${r.to}T00:00:00Z`).getTime() - new Date(`${r.from}T00:00:00Z`).getTime()) / DAY) + 1
}

export function previousRange(r: DateRange): DateRange {
  const len = rangeLength(r)
  return { from: addDays(r.from, -len), to: addDays(r.from, -1) }
}

export function daysIn(r: DateRange): string[] {
  const out: string[] = []
  const len = Math.min(rangeLength(r), 400)
  for (let i = 0; i < len; i++) out.push(addDays(r.from, i))
  return out
}

export const inRange = (date: string, r: DateRange) => {
  const d = date.slice(0, 10)
  return d >= r.from && d <= r.to
}

/** Chart-friendly short date label (noon avoids timezone day-shifts). */
export const dayLabel = (date: string) => fmt.date(`${date}T12:00:00`, 'd MMM')
export const rangeLabel = (r: DateRange) => `${fmt.date(`${r.from}T12:00:00`, 'd MMM')} – ${fmt.date(`${r.to}T12:00:00`, 'd MMM yyyy')}`

/** Relative change; null when there is no baseline to compare with. */
export function delta(cur: number, prev: number): number | null {
  if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev === 0) return null
  return (cur - prev) / Math.abs(prev)
}

// ─── Metrics ──────────────────────────────────────────────────────────────────
export interface Agg {
  spend: number
  impressions: number
  clicks: number
  leads: number
  revenue: number
}
export const emptyAgg = (): Agg => ({ spend: 0, impressions: 0, clicks: 0, leads: 0, revenue: 0 })

export function addAgg(a: Agg, m: Agg) {
  a.spend += m.spend
  a.impressions += m.impressions
  a.clicks += m.clicks
  a.leads += m.leads
  a.revenue += m.revenue
  return a
}

export const ratio = (n: number, d: number) => (d > 0 ? n / d : 0)

export function derive(a: Agg) {
  return {
    ...a,
    ctr: ratio(a.clicks, a.impressions),
    cpc: ratio(a.spend, a.clicks),
    cpl: ratio(a.spend, a.leads),
    roas: ratio(a.revenue, a.spend),
  }
}
export type Derived = ReturnType<typeof derive>

export function aggregateByCampaign(metrics: AdMetricDaily[], r: DateRange) {
  const out = new Map<string, Agg>()
  for (const m of metrics) {
    if (!inRange(m.date, r)) continue
    const a = out.get(m.campaign_id) ?? emptyAgg()
    out.set(m.campaign_id, addAgg(a, m))
  }
  return out
}

export function sumAgg(metrics: Agg[]) {
  return metrics.reduce((a, m) => addAgg(a, m), emptyAgg())
}

// ─── Platforms ───────────────────────────────────────────────────────────────
/** Fixed order → fixed chart colour: a platform keeps its colour everywhere. */
export const PLATFORM_ORDER: AdPlatform[] = ['meta', 'google', 'tiktok', 'linkedin']
export const platformColour = (c: ChartColors, p: AdPlatform) => c.series[PLATFORM_ORDER.indexOf(p)] ?? c.axis

export const STATUS_OPTIONS: { value: AdStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'in_review', label: 'In review' },
  { value: 'draft', label: 'Draft' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'ended', label: 'Ended' },
]

export const OBJECTIVES = [
  { value: 'leads', label: 'Leads', description: 'Collect enquiries with instant lead forms.' },
  { value: 'messages', label: 'Messages', description: 'Start conversations in Messenger, Instagram or WhatsApp.' },
  { value: 'traffic', label: 'Traffic', description: 'Send people to your website or booking page.' },
  { value: 'sales', label: 'Sales', description: 'Drive bookings and purchases.' },
  { value: 'awareness', label: 'Awareness', description: 'Reach as many local people as possible.' },
  { value: 'engagement', label: 'Engagement', description: 'Get more likes, comments and shares.' },
] as const

export const money = (n: number) => fmt.currency(n, 'AUD')
export const money2 = (n: number) => fmt.currency(n, 'AUD', 2)
export const roasFmt = (n: number) => `${n.toFixed(2)}×`

/** CSV cell escaping. */
export function toCsv(rows: (string | number | null | undefined)[][]) {
  return rows.map((r) => r.map((v) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }).join(',')).join('\n')
}
