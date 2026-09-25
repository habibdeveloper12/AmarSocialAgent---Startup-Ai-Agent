// /ads — KPIs, alerts, cross-platform comparison, daily trends and the unified campaigns table.

import { motion } from 'framer-motion'
import { DollarSign, Gauge, TrendingUp, Users } from 'lucide-react'
import { useMemo } from 'react'
import { AD_PLATFORMS, type AdPlatform } from '@shared/channels.ts'
import type { AdMetricDaily } from '@shared/types.ts'
import { ChartCard, ChartLegend, useChartColors } from '@/components/charts'
import { ErrorState, KpiCard } from '@/components/common'
import { Card, Skeleton } from '@/components/ui/primitives'
import { fmt } from '@/lib/utils'
import { AdAlerts } from './Alerts'
import { CampaignsTable } from './CampaignsTable'
import { useAdsRange, useCampaignRows } from './data'
import { addAgg, daysIn, delta, derive, emptyAgg, inRange, money, money2, PLATFORM_ORDER, platformColour, roasFmt, sumAgg, type DateRange } from './lib'
import { CategoryBars, TrendChart } from './ui'

export function AdsOverview() {
  const { range } = useAdsRange()
  const data = useCampaignRows(range.range)
  const { rows, prevAgg, isLoading } = data
  const cur = useMemo(() => derive(sumAgg(rows)), [rows])
  const prev = useMemo(() => derive(sumAgg([...prevAgg.values()])), [prevAgg])
  const platforms = useMemo(() => PLATFORM_ORDER.filter((p) => data.campaigns.some((c) => c.platform === p)), [data.campaigns])

  if (data.error) return <ErrorState error={data.error} onRetry={data.refetch} />

  const kpis = [
    { label: 'Spend', value: money(cur.spend), delta: delta(cur.spend, prev.spend), icon: DollarSign, invert: false },
    { label: 'Leads', value: fmt.number(cur.leads), delta: delta(cur.leads, prev.leads), icon: Users, invert: false },
    { label: 'Cost per lead', value: cur.leads ? money2(cur.cpl) : '—', delta: delta(cur.cpl, prev.cpl), icon: Gauge, invert: true },
    { label: 'ROAS', value: cur.spend ? roasFmt(cur.roas) : '—', delta: delta(cur.roas, prev.roas), icon: TrendingUp, invert: false },
  ]

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k, i) => (
          <motion.div key={k.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <KpiCard label={k.label} value={k.value} delta={k.delta} icon={k.icon} loading={isLoading} invertDelta={k.invert} hint="No previous period data" />
          </motion.div>
        ))}
      </div>

      <AdAlerts campaigns={data.campaigns} />

      <PlatformComparison rows={rows} platforms={platforms} loading={isLoading} />
      <DailyTrends metrics={data.metrics} campaigns={data.campaigns} platforms={platforms} range={range.range} loading={isLoading} />

      <div>
        <h2 className="mb-3 text-base font-semibold">Campaigns</h2>
        <CampaignsTable rows={rows} loading={isLoading} />
      </div>
    </div>
  )
}

export function PlatformComparison({ rows, platforms, loading }: { rows: { platform: AdPlatform; spend: number; impressions: number; clicks: number; leads: number; revenue: number }[]; platforms: AdPlatform[]; loading?: boolean }) {
  const c = useChartColors()
  const byPlatform = useMemo(() => platforms.map((p) => ({ platform: p, ...derive(sumAgg(rows.filter((r) => r.platform === p))) })), [rows, platforms])
  const metricsDef = [
    { title: 'Spend', get: (d: (typeof byPlatform)[number]) => d.spend, format: money },
    { title: 'Leads', get: (d: (typeof byPlatform)[number]) => d.leads, format: (v: number) => fmt.number(v) },
    { title: 'Cost per lead', get: (d: (typeof byPlatform)[number]) => d.cpl, format: money2 },
    { title: 'ROAS', get: (d: (typeof byPlatform)[number]) => d.roas, format: roasFmt },
  ]
  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-[15px] font-semibold">Cross-platform comparison</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">Each measure on its own scale. Colour identifies the platform.</p>
        </div>
        <ChartLegend items={platforms.map((p) => ({ label: AD_PLATFORMS[p].label, color: platformColour(c, p) }))} />
      </div>
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-44" />)}</div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metricsDef.map((m) => (
            <div key={m.title} className="rounded-xl border border-border/60 p-3">
              <div className="mb-1 flex items-baseline justify-between">
                <span className="text-[13px] font-medium text-muted-foreground">{m.title}</span>
              </div>
              <div className="h-40">
                <CategoryBars name={m.title} format={m.format} data={byPlatform.map((d) => ({ label: AD_PLATFORMS[d.platform].label.replace(' Ads', ''), value: Math.round(m.get(d) * 100) / 100, color: platformColour(c, d.platform) }))} />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

export function dailyByPlatform(metrics: AdMetricDaily[], campaignPlatform: Map<string, AdPlatform>, range: DateRange) {
  const days = daysIn(range)
  const idx = new Map(days.map((d, i) => [d, i]))
  const rows = days.map((d) => ({ date: d, byP: {} as Record<string, ReturnType<typeof emptyAgg>> }))
  for (const m of metrics) {
    if (!inRange(m.date, range)) continue
    const p = campaignPlatform.get(m.campaign_id)
    const i = idx.get(m.date)
    if (!p || i == null) continue
    rows[i].byP[p] = addAgg(rows[i].byP[p] ?? emptyAgg(), m)
  }
  return rows
}

function DailyTrends({ metrics, campaigns, platforms, range, loading }: { metrics: AdMetricDaily[]; campaigns: { id: string; platform: AdPlatform }[]; platforms: AdPlatform[]; range: DateRange; loading?: boolean }) {
  const c = useChartColors()
  const { spend, leads } = useMemo(() => {
    const map = new Map(campaigns.map((x) => [x.id, x.platform]))
    const daily = dailyByPlatform(metrics, map, range)
    const pick = (k: 'spend' | 'leads') => daily.map((d) => ({ date: d.date, ...Object.fromEntries(platforms.map((p) => [p, Math.round((d.byP[p]?.[k] ?? 0) * 100) / 100])) }))
    return { spend: pick('spend'), leads: pick('leads') }
  }, [metrics, campaigns, platforms, range])
  const series = platforms.map((p) => ({ key: p, name: AD_PLATFORMS[p].label, color: platformColour(c, p) }))
  const legend = <ChartLegend items={series.map((s) => ({ label: s.name, color: s.color }))} />
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard title="Daily spend by platform" description="Stacked — total height is the day’s spend" legend={legend}>
        {loading ? <Skeleton className="size-full" /> : <TrendChart kind="bar" stacked data={spend} series={series} format={(v) => fmt.currency(v, 'AUD', 0)} />}
      </ChartCard>
      <ChartCard title="Daily leads by platform" description="Stacked — total height is the day’s leads" legend={legend}>
        {loading ? <Skeleton className="size-full" /> : <TrendChart kind="bar" stacked data={leads} series={series} format={(v) => fmt.number(v)} />}
      </ChartCard>
    </div>
  )
}
