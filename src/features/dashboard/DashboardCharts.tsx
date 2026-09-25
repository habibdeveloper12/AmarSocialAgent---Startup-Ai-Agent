import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BarChart3 } from 'lucide-react'
import { CHANNELS } from '@shared/channels.ts'
import { ChartCard, ChartLegend, ChartTooltip, axisProps, useChartColors } from '@/components/charts'
import { EmptyState } from '@/components/common'
import { Segmented } from '@/components/ui/form-controls'
import { fmt } from '@/lib/utils'
import type { DashboardData } from './useDashboardData'

const dayLabel = (d: string | number) => fmt.date(`${d}T00:00:00`, 'd MMM')

function ChartSkeleton() {
  return (
    <div className="flex h-full items-end gap-2 px-3 pb-2">
      {[40, 65, 50, 80, 55, 70, 45, 60].map((h, i) => <div key={i} aria-hidden className="skeleton flex-1 rounded-lg" style={{ height: `${h}%` }} />)}
    </div>
  )
}

export function MessagesByChannelChart({ data }: { data: DashboardData['messagesByChannel'] }) {
  const c = useChartColors()
  const rows = data?.map((r) => ({ ...r, label: CHANNELS[r.type].shortLabel }))
  return (
    <ChartCard
      title="Messages by channel"
      description="Last 7 days, excluding internal notes"
      legend={<ChartLegend items={[{ label: 'Inbound', color: c.series[0] }, { label: 'Outbound', color: c.series[1] }]} />}
      height={280}
      className="h-full"
    >
      {!rows ? <ChartSkeleton /> : rows.length === 0 ? (
        <EmptyState compact icon={BarChart3} title="No messages yet" description="Connect a messaging channel to start receiving conversations." action={<Link className="text-sm font-medium text-[#2b6cb0] hover:underline dark:text-accent" to="/channels">Connect a channel</Link>} />
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }} barGap={2} barCategoryGap="22%">
            <CartesianGrid stroke={c.grid} horizontal={false} />
            <XAxis type="number" {...axisProps(c)} allowDecimals={false} />
            <YAxis type="category" dataKey="label" {...axisProps(c)} width={82} interval={0} />
            <Tooltip cursor={{ fill: c.grid, opacity: 0.4 }} content={<ChartTooltip />} />
            <Bar dataKey="inbound" name="Inbound" fill={c.series[0]} radius={[0, 4, 4, 0]} maxBarSize={12} />
            <Bar dataKey="outbound" name="Outbound" fill={c.series[1]} radius={[0, 4, 4, 0]} maxBarSize={12} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  )
}

type EngagementMetric = 'engagement' | 'reach' | 'impressions'
const METRIC_LABEL: Record<EngagementMetric, string> = { engagement: 'Engagements', reach: 'Reach', impressions: 'Impressions' }

export function EngagementChart({ data }: { data: DashboardData['engagementSeries'] }) {
  const c = useChartColors()
  const [metric, setMetric] = useState<EngagementMetric>('engagement')
  const colour = c.series[2]
  const total = data?.reduce((s, r) => s + r[metric], 0) ?? 0
  return (
    <ChartCard
      title="Engagement over time"
      description={data?.length ? `${fmt.compact(total)} ${METRIC_LABEL[metric].toLowerCase()} · last 30 days` : 'Last 30 days across social channels'}
      legend={
        <Segmented
          size="sm"
          value={metric}
          onChange={setMetric}
          options={[{ value: 'engagement', label: 'Engagement' }, { value: 'reach', label: 'Reach' }, { value: 'impressions', label: 'Impr.' }]}
        />
      }
      height={280}
      className="h-full"
    >
      {!data ? <ChartSkeleton /> : data.length === 0 ? (
        <EmptyState compact icon={BarChart3} title="No social metrics yet" description="Metrics appear once a social channel has synced." action={<Link className="text-sm font-medium text-[#2b6cb0] hover:underline dark:text-accent" to="/channels">Manage channels</Link>} />
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
            <defs>
              <linearGradient id="dash-eng" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={colour} stopOpacity={0.28} />
                <stop offset="100%" stopColor={colour} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={c.grid} vertical={false} />
            <XAxis dataKey="date" {...axisProps(c)} tickFormatter={dayLabel} minTickGap={28} />
            <YAxis {...axisProps(c)} tickFormatter={(v: number) => fmt.compact(v)} width={44} />
            <Tooltip cursor={{ stroke: c.axis, strokeDasharray: '3 3' }} content={<ChartTooltip labelFormatter={dayLabel} />} />
            <Area type="monotone" dataKey={metric} name={METRIC_LABEL[metric]} stroke={colour} strokeWidth={2} fill="url(#dash-eng)" activeDot={{ r: 4, strokeWidth: 2, stroke: c.surface }} />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  )
}

/** Spend and leads use different units, so they are two aligned small charts sharing the same days, never a dual axis. */
export function AdSpendLeadsChart({ data, currency }: { data: DashboardData['adSeries']; currency: string }) {
  const c = useChartColors()
  const spend = data?.reduce((s, r) => s + r.spend, 0) ?? 0
  const leads = data?.reduce((s, r) => s + r.leads, 0) ?? 0
  const hasData = data?.some((r) => r.spend > 0 || r.leads > 0)
  const small = (key: 'spend' | 'leads', colour: string, name: string, format: (v: number) => string, showX: boolean) => (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data ?? []} margin={{ top: 4, right: 8, left: -8, bottom: 0 }} syncId="dash-ads">
        <CartesianGrid stroke={c.grid} vertical={false} />
        <XAxis dataKey="date" {...axisProps(c)} tickFormatter={dayLabel} minTickGap={24} hide={!showX} />
        <YAxis {...axisProps(c)} tickFormatter={(v: number) => (key === 'spend' ? fmt.compact(v) : String(v))} allowDecimals={false} width={44} tickCount={3} />
        <Tooltip cursor={{ fill: c.grid, opacity: 0.4 }} content={<ChartTooltip labelFormatter={dayLabel} formatter={(v) => format(v)} />} />
        <Bar dataKey={key} name={name} fill={colour} radius={[4, 4, 0, 0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  )
  return (
    <ChartCard
      title="Ad spend and leads"
      description="Last 14 days, all ad platforms"
      className="h-full"
      legend={hasData ? <ChartLegend items={[{ label: `Spend · ${fmt.currency(spend, currency)}`, color: c.series[3] }, { label: `Leads · ${fmt.number(leads)}`, color: c.series[4] }]} /> : undefined}
      height={280}
    >
      {!data ? <ChartSkeleton /> : !hasData ? (
        <EmptyState compact icon={BarChart3} title="No ad activity" description="Connect an ad account to see spend and leads here." action={<Link className="text-sm font-medium text-[#2b6cb0] hover:underline dark:text-accent" to="/ads">Go to Ads</Link>} />
      ) : (
        <div className="flex h-full flex-col">
          <div className="px-2 text-[11px] font-medium text-muted-foreground">Spend ({currency})</div>
          <div className="min-h-0 flex-1">{small('spend', c.series[3], 'Spend', (v) => fmt.currency(v, currency), false)}</div>
          <div className="px-2 pt-1 text-[11px] font-medium text-muted-foreground">Leads</div>
          <div className="min-h-0 flex-[1.2]">{small('leads', c.series[4], 'Leads', (v) => fmt.number(v), true)}</div>
        </div>
      )}
    </ChartCard>
  )
}
