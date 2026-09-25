// /ads/campaigns/:campaignId — KPIs, daily spend + leads, ad sets and ads with creative previews.

import { motion } from 'framer-motion'
import { AlertOctagon, ArrowLeft, Copy, DollarSign, Gauge, ImageOff, MapPin, MousePointerClick, Pencil, Target, TrendingUp, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AD_PLATFORMS } from '@shared/channels.ts'
import { f } from '@shared/db.ts'
import { useWorkspace } from '@/app/session'
import { useList, useRow } from '@/data/hooks'
import { ChartCard, useChartColors } from '@/components/charts'
import { EmptyState, ErrorState, KpiCard, PageHeader, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/overlays'
import { Badge, Card, CardDescription, CardHeader, CardTitle, Skeleton } from '@/components/ui/primitives'
import { permissionHint } from '@/lib/permissions'
import { fmt } from '@/lib/utils'
import { BudgetDialog, PauseResumeButton, useDuplicateCampaign } from './actions'
import { AdAlerts } from './Alerts'
import { useAdsRange } from './data'
import { addAgg, daysIn, delta, derive, emptyAgg, inRange, money, money2, platformColour, previousRange, rangeLabel, roasFmt } from './lib'
import { DateRangePicker, PlatformIcon, TrendChart } from './ui'

export function CampaignDetail() {
  const { campaignId } = useParams()
  const navigate = useNavigate()
  const { can } = useWorkspace()
  const { range, setRange } = useAdsRange()
  const c = useChartColors()
  const campaign = useRow('ad_campaigns', campaignId)
  const metrics = useList('ad_metrics_daily', { filters: [f.eq('campaign_id', campaignId)] }, { enabled: !!campaignId })
  const sets = useList('ad_sets', { filters: [f.eq('campaign_id', campaignId)] }, { enabled: !!campaignId })
  const ads = useList('ads', { filters: [f.eq('campaign_id', campaignId)] }, { enabled: !!campaignId })
  const allCampaigns = useList('ad_campaigns')
  const account = useRow('ad_accounts', campaign.data?.ad_account_id)
  const [budgetOpen, setBudgetOpen] = useState(false)
  const dup = useDuplicateCampaign()

  const { cur, prev, daily } = useMemo(() => {
    const m = metrics.data ?? []
    const r = range.range
    const pr = previousRange(r)
    const cur = emptyAgg(), prev = emptyAgg()
    const days = daysIn(r)
    const byDay = new Map(days.map((d) => [d, emptyAgg()]))
    for (const x of m) {
      if (inRange(x.date, r)) { addAgg(cur, x); addAgg(byDay.get(x.date) ?? emptyAgg(), x) }
      else if (inRange(x.date, pr)) addAgg(prev, x)
    }
    return { cur: derive(cur), prev: derive(prev), daily: days.map((d) => ({ date: d, spend: Math.round(byDay.get(d)!.spend * 100) / 100, leads: byDay.get(d)!.leads })) }
  }, [metrics.data, range.range])

  if (campaign.error) return <ErrorState error={campaign.error} onRetry={() => campaign.refetch()} />
  if (campaign.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-80" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>
        <div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-72" /><Skeleton className="h-72" /></div>
      </div>
    )
  }
  const camp = campaign.data
  if (!camp) {
    return <EmptyState icon={Target} title="Campaign not found" description="It may have been deleted, or it belongs to another workspace." action={<Button onClick={() => navigate('/ads')}><ArrowLeft /> Back to campaigns</Button>} />
  }
  const colour = platformColour(c, camp.platform)
  const canManage = can('ads.manage')
  const loading = metrics.isLoading
  const kpis = [
    { label: 'Spend', value: money(cur.spend), d: delta(cur.spend, prev.spend), icon: DollarSign },
    { label: 'Leads', value: fmt.number(cur.leads), d: delta(cur.leads, prev.leads), icon: Users },
    { label: 'Cost per lead', value: cur.leads ? money2(cur.cpl) : '—', d: delta(cur.cpl, prev.cpl), icon: Gauge, invert: true },
    { label: 'ROAS', value: cur.spend ? roasFmt(cur.roas) : '—', d: delta(cur.roas, prev.roas), icon: TrendingUp },
    { label: 'Clicks', value: fmt.number(cur.clicks), d: delta(cur.clicks, prev.clicks), icon: MousePointerClick },
    { label: 'CTR', value: fmt.percent(cur.ctr, 2), d: delta(cur.ctr, prev.ctr), icon: Target },
  ]

  return (
    <div className="space-y-6">
      <Link to="/ads" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> All campaigns</Link>
      <PageHeader
        className="mb-0"
        title={<span className="flex items-center gap-3"><PlatformIcon platform={camp.platform} size={32} /> <span className="min-w-0 break-words">{camp.name}</span></span>}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={camp.status} />
            <span>{AD_PLATFORMS[camp.platform].label}</span>·<span className="capitalize">{camp.objective}</span>·<span>{money(camp.daily_budget)}/day</span>
            {account.data && <>·<span>{account.data.name}</span></>}
          </span>
        }
        actions={
          <>
            <DateRangePicker value={range} onChange={setRange} />
            <PauseResumeButton campaign={camp} />
            {canManage ? (
              <>
                <Button variant="outline" size="sm" onClick={() => setBudgetOpen(true)}><Pencil /> Budget</Button>
                <Button variant="outline" size="sm" loading={dup.pending} onClick={async () => { const copy = await dup.run(camp); navigate(`/ads/campaigns/${copy.id}`) }}><Copy /> Duplicate</Button>
              </>
            ) : (
              <Tooltip content={permissionHint('ads.manage')}><span tabIndex={0}><Button variant="outline" size="sm" disabled><Pencil /> Budget</Button></span></Tooltip>
            )}
          </>
        }
      />

      <AdAlerts campaigns={allCampaigns.data ?? []} campaignId={camp.id} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {kpis.map((k, i) => (
          <motion.div key={k.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
            <KpiCard label={k.label} value={k.value} delta={k.d} icon={k.icon} loading={loading} invertDelta={k.invert} hint="vs previous period" />
          </motion.div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Daily spend" description={rangeLabel(range.range)}>
          {loading ? <Skeleton className="size-full" /> : <TrendChart kind="bar" data={daily} series={[{ key: 'spend', name: 'Spend', color: colour }]} format={(v) => fmt.currency(v, 'AUD', 0)} />}
        </ChartCard>
        <ChartCard title="Daily leads" description={rangeLabel(range.range)}>
          {loading ? <Skeleton className="size-full" /> : <TrendChart kind="line" data={daily} series={[{ key: 'leads', name: 'Leads', color: colour }]} format={(v) => fmt.number(v)} />}
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><div><CardTitle>Ad sets</CardTitle><CardDescription>Lifetime totals reported by {AD_PLATFORMS[camp.platform].label}</CardDescription></div></CardHeader>
          {sets.isLoading ? <div className="space-y-2 px-5 pb-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div> : !sets.data?.length ? (
            <EmptyState compact icon={Target} title="No ad sets" description="Ad sets appear here once the campaign is set up on the platform." />
          ) : (
            <div className="overflow-x-auto px-2 pb-3">
              <table className="w-full min-w-[640px] text-sm">
                <thead><tr className="border-b border-border/60 text-xs text-muted-foreground">
                  <th className="px-3 py-2 text-left font-semibold">Ad set</th><th className="px-3 py-2 text-left font-semibold">Status</th>
                  <th className="px-3 py-2 text-right font-semibold">Budget</th><th className="px-3 py-2 text-right font-semibold">Spend</th>
                  <th className="px-3 py-2 text-right font-semibold">CTR</th><th className="px-3 py-2 text-right font-semibold">Leads</th><th className="px-3 py-2 text-right font-semibold">CPL</th>
                </tr></thead>
                <tbody>
                  {sets.data.map((s) => {
                    const d = derive(s.totals)
                    return (
                      <tr key={s.id} className="border-b border-border/40 last:border-0">
                        <td className="px-3 py-2.5"><div className="font-medium">{s.name}</div><div className="text-xs text-muted-foreground">{s.audience_summary}</div></td>
                        <td className="px-3 py-2.5"><StatusBadge status={s.status} /></td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{money(s.daily_budget)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{money(d.spend)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmt.percent(d.ctr, 2)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmt.number(d.leads)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{d.leads ? money2(d.cpl) : '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card>
          <CardHeader><div><CardTitle>Audience</CardTitle><CardDescription>Targeting and schedule</CardDescription></div></CardHeader>
          <div className="space-y-3 px-5 pb-5 text-sm">
            <div className="flex items-start gap-2"><MapPin className="mt-0.5 size-4 text-muted-foreground" /><span>{camp.audience.locations.join(', ') || 'Anywhere'}</span></div>
            <div className="text-muted-foreground">Ages <span className="font-medium text-foreground">{camp.audience.age_min}–{camp.audience.age_max}</span> · <span className="capitalize">{camp.audience.genders === 'all' ? 'All genders' : camp.audience.genders}</span></div>
            <div className="flex flex-wrap gap-1.5">{camp.audience.interests.map((i) => <Badge key={i} variant="outline">{i}</Badge>)}</div>
            <div className="text-muted-foreground">Runs {fmt.date(`${camp.start_date}T12:00:00`)} → {camp.end_date ? fmt.date(`${camp.end_date}T12:00:00`) : 'ongoing'}</div>
          </div>
        </Card>
      </div>

      <div>
        <h2 className="mb-3 text-base font-semibold">Ads</h2>
        {ads.isLoading ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-80" />)}</div> : !ads.data?.length ? (
          <Card><EmptyState compact icon={ImageOff} title="No ads in this campaign" description="Add creative in the campaign wizard or on the ad platform." action={<Button size="sm" onClick={() => navigate('/ads/new')}>Create campaign</Button>} /></Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {ads.data.map((a, i) => {
              const d = derive(a.totals)
              return (
                <motion.div key={a.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                  <Card className="flex h-full flex-col overflow-hidden">
                    <div className="relative aspect-[1.91/1] bg-muted">
                      {a.creative.media_url ? <img src={a.creative.media_url} alt={`Creative for ${a.name}`} className="size-full object-cover" /> : <div className="flex size-full items-center justify-center text-muted-foreground"><ImageOff className="size-6" /></div>}
                      <div className="absolute left-2 top-2"><StatusBadge status={a.status} className="shadow-soft" /></div>
                    </div>
                    <div className="flex flex-1 flex-col gap-2 p-4">
                      <div className="font-semibold leading-snug">{a.creative.headline}</div>
                      <p className="line-clamp-2 text-[13px] text-muted-foreground">{a.creative.body}</p>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate text-muted-foreground">{a.name}</span>
                        <Badge variant="outline">{a.creative.cta}</Badge>
                      </div>
                      {a.rejection_reason && (
                        <div className="flex gap-2 rounded-xl border border-danger/30 bg-danger-soft p-2.5 text-xs">
                          <AlertOctagon className="mt-0.5 size-4 shrink-0 text-danger" />
                          <div><div className="font-semibold">Rejected by {AD_PLATFORMS[camp.platform].label}</div><div className="text-muted-foreground">{a.rejection_reason}</div></div>
                        </div>
                      )}
                      <div className="mt-auto grid grid-cols-3 gap-2 border-t border-border/60 pt-3 text-center">
                        <div><div className="text-[11px] text-muted-foreground">Spend</div><div className="text-sm font-semibold tabular-nums">{money(d.spend)}</div></div>
                        <div><div className="text-[11px] text-muted-foreground">Leads</div><div className="text-sm font-semibold tabular-nums">{fmt.number(d.leads)}</div></div>
                        <div><div className="text-[11px] text-muted-foreground">CPL</div><div className="text-sm font-semibold tabular-nums">{d.leads ? money2(d.cpl) : '—'}</div></div>
                      </div>
                    </div>
                  </Card>
                </motion.div>
              )
            })}
          </div>
        )}
      </div>
      <BudgetDialog campaign={camp} open={budgetOpen} onOpenChange={setBudgetOpen} />
    </div>
  )
}
