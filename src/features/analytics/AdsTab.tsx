// /analytics/ads — spend, leads, cost per lead and ROAS across every connected ad platform.

import { DollarSign, Gauge, MousePointerClick, TrendingUp, Users } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { AD_PLATFORMS } from '@shared/channels.ts'
import { f } from '@shared/db.ts'
import type { AdCampaign } from '@shared/types.ts'
import { useChartColors } from '@/components/charts'
import { ErrorState, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { useList } from '@/data/hooks'
import { fmt } from '@/lib/utils'
import { aggregateByCampaign, derive, emptyAgg, PLATFORM_ORDER, platformColour, roasFmt, sumAgg, type Derived } from '../ads/lib'
import { CategoryBars, PlatformLabel, TrendChart } from '../ads/ui'
import { ChartBox, ChartGrid, DataTable, GhostLegend, KpiRow, kpiReport, tableReport, type Column, type KpiDef } from './components'
import { useAnalytics, useRegisterReport } from './context'
import { money, money2, pct, perDay, round, trendRows, within } from './lib'

type CampaignRow = AdCampaign & Derived

const COLUMNS: Column<CampaignRow>[] = [
  { header: 'Campaign', cell: (r) => <span className="whitespace-nowrap font-medium">{r.name}</span>, csv: (r) => r.name },
  { header: 'Platform', cell: (r) => <PlatformLabel platform={r.platform} />, csv: (r) => AD_PLATFORMS[r.platform].label },
  { header: 'Status', cell: (r) => <StatusBadge status={r.status} />, csv: (r) => r.status },
  { header: 'Spend', align: 'right', cell: (r) => money(r.spend), csv: (r) => r.spend.toFixed(2) },
  { header: 'Impressions', align: 'right', cell: (r) => fmt.compact(r.impressions), csv: (r) => r.impressions },
  { header: 'CTR', align: 'right', cell: (r) => (r.impressions ? pct(r.ctr) : '—'), csv: (r) => (r.ctr * 100).toFixed(2) + '%' },
  { header: 'Leads', align: 'right', cell: (r) => fmt.number(r.leads), csv: (r) => r.leads },
  { header: 'CPL', align: 'right', cell: (r) => (r.leads ? money2(r.cpl) : '—'), csv: (r) => (r.leads ? r.cpl.toFixed(2) : '') },
  { header: 'ROAS', align: 'right', cell: (r) => (r.spend ? roasFmt(r.roas) : '—'), csv: (r) => r.roas.toFixed(2) },
]

export function AdsTab() {
  const { range, prev, fetchFrom, compare } = useAnalytics()
  const navigate = useNavigate()
  const c = useChartColors()
  const campaigns = useList('ad_campaigns')
  const metrics = useList('ad_metrics_daily', { filters: [f.gte('date', fetchFrom), f.lte('date', range.to)] })
  const loading = campaigns.isLoading || metrics.isLoading
  const error = campaigns.error ?? metrics.error

  const data = useMemo(() => {
    const m = metrics.data ?? []
    const camps = campaigns.data ?? []
    const aggCur = aggregateByCampaign(m, range)
    const aggPrev = aggregateByCampaign(m, prev)
    const cur = derive(sumAgg([...aggCur.values()]))
    const before = derive(sumAgg([...aggPrev.values()]))
    const kpis: KpiDef[] = [
      { label: 'Ad spend', current: cur.spend, previous: before.spend, format: money, icon: DollarSign },
      { label: 'Leads', current: cur.leads, previous: before.leads, format: fmt.number, icon: Users },
      { label: 'Cost per lead', current: cur.cpl, previous: before.cpl, format: money2, icon: Gauge, invert: true, empty: !cur.leads },
      { label: 'ROAS', current: cur.roas, previous: before.roas, format: roasFmt, icon: TrendingUp, empty: !cur.spend },
      { label: 'Click-through rate', current: cur.ctr, previous: before.ctr, format: (n) => fmt.percent(n, 2), icon: MousePointerClick, empty: !cur.impressions },
    ]
    const mCur = within(m, range, (x) => x.date)
    const mPrev = within(m, prev, (x) => x.date)
    const spend = trendRows(range, { spend: perDay(mCur, range, (x) => x.date, (x) => x.spend) }, compare ? perDay(mPrev, prev, (x) => x.date, (x) => x.spend) : undefined, 2)
    const leads = trendRows(range, { leads: perDay(mCur, range, (x) => x.date, (x) => x.leads) }, compare ? perDay(mPrev, prev, (x) => x.date, (x) => x.leads) : undefined)

    const rows: CampaignRow[] = camps.map((x) => ({ ...x, ...derive(aggCur.get(x.id) ?? emptyAgg()), id: x.id })).filter((r) => r.spend > 0 || r.leads > 0).sort((a, b) => b.spend - a.spend)
    const platforms = PLATFORM_ORDER.filter((p) => camps.some((x) => x.platform === p))
    const byPlatform = platforms.map((p) => ({ platform: p, ...derive(sumAgg(rows.filter((r) => r.platform === p))) }))
    return { kpis, spend, leads, rows, byPlatform, hasData: mCur.some((x) => x.spend > 0 || x.leads > 0) }
  }, [metrics.data, campaigns.data, range, prev, compare])

  const report = useMemo(() => (loading ? null : { tab: 'Ads', kpis: kpiReport(data.kpis), tables: [tableReport('Campaigns', COLUMNS, data.rows)] }), [loading, data])
  useRegisterReport(report)

  if (error) return <ErrorState error={error} onRetry={() => { campaigns.refetch(); metrics.refetch() }} />

  const platformBars = (get: (d: (typeof data.byPlatform)[number]) => number) =>
    data.byPlatform.map((d) => ({ label: AD_PLATFORMS[d.platform].label.replace(' Ads', ''), value: round(get(d), 2), color: platformColour(c, d.platform) }))

  return (
    <div className="space-y-6">
      <KpiRow items={data.kpis} loading={loading} />
      <ChartGrid>
        <ChartBox title="Daily ad spend" description="All platforms, AUD" loading={loading} empty={!data.hasData} legend={<GhostLegend label="Spend" />}>
          <TrendChart kind="area" data={data.spend} series={[{ key: 'spend', name: 'Spend', color: c.series[0] }]} ghost={compare} format={(v) => fmt.currency(v, 'AUD', 0)} />
        </ChartBox>
        <ChartBox title="Daily leads" description="Leads reported by the ad platforms" loading={loading} empty={!data.hasData} legend={<GhostLegend label="Leads" />}>
          <TrendChart data={data.leads} series={[{ key: 'leads', name: 'Leads', color: c.series[0] }]} ghost={compare} format={fmt.number} />
        </ChartBox>
        <ChartBox title="Spend by platform" description="Colour identifies the platform, as in Ads Manager" loading={loading} empty={!data.byPlatform.length}>
          <CategoryBars name="Spend" format={(v) => fmt.currency(v, 'AUD', 0)} data={platformBars((d) => d.spend)} />
        </ChartBox>
        <ChartBox title="Cost per lead by platform" description="Lower is better" loading={loading} empty={!data.byPlatform.length}>
          <CategoryBars name="Cost per lead" format={money2} data={platformBars((d) => d.cpl)} />
        </ChartBox>
      </ChartGrid>
      <DataTable
        title="Campaign performance"
        description="Campaigns with spend or leads in this period"
        columns={COLUMNS}
        rows={data.rows}
        rowKey={(r) => r.id}
        loading={loading}
        emptyIcon={DollarSign}
        emptyTitle="No ad activity in this period"
        emptyDescription="Connect an ad account or launch a campaign to see spend and leads here."
        emptyAction={<Button size="sm" onClick={() => navigate('/ads')}>Open Ads Manager</Button>}
      />
    </div>
  )
}
