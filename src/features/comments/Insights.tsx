// KPI row, daily volume chart and sentiment / post breakdowns for the comments feed.

import { MessageCircleWarning, MessagesSquare, Target, TimerReset } from 'lucide-react'
import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import type { Comment, Sentiment } from '@shared/types.ts'
import { ChartCard, ChartLegend, ChartTooltip, axisProps, useChartColors } from '@/components/charts'
import { KpiCard } from '@/components/common'
import { Card, CardContent, CardHeader, CardTitle, Skeleton } from '@/components/ui/primitives'
import { cn, fmt } from '@/lib/utils'
import { SENTIMENTS } from './lib'

const DAYS = 14

export function CommentKpis({ comments, loading, onPick }: { comments: Comment[]; loading: boolean; onPick: (p: { status?: 'unreplied'; sentiment?: Sentiment }) => void }) {
  const stats = useMemo(() => {
    const top = comments.filter((c) => !c.parent_id && c.status !== 'deleted')
    const unreplied = top.filter((c) => c.status === 'unreplied')
    const replied = top.filter((c) => c.status === 'replied').length
    const leads = top.filter((c) => c.sentiment === 'lead')
    const negative = top.filter((c) => c.sentiment === 'negative')
    return {
      unreplied: unreplied.length,
      leads: leads.length,
      leadsOpen: leads.filter((c) => c.status === 'unreplied').length,
      negative: negative.length,
      negativeOpen: negative.filter((c) => c.status === 'unreplied').length,
      rate: replied + unreplied.length ? replied / (replied + unreplied.length) : 0,
      total: top.length,
    }
  }, [comments])

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      <KpiCard label="Unreplied" value={fmt.number(stats.unreplied)} icon={MessagesSquare} loading={loading} hint={`of ${fmt.number(stats.total)} comments`} onClick={() => onPick({ status: 'unreplied' })} />
      <KpiCard label="Leads" value={fmt.number(stats.leads)} icon={Target} loading={loading} hint={`${stats.leadsOpen} awaiting a reply`} onClick={() => onPick({ sentiment: 'lead' })} />
      <KpiCard label="Negative" value={fmt.number(stats.negative)} icon={MessageCircleWarning} loading={loading} hint={`${stats.negativeOpen} awaiting a reply`} onClick={() => onPick({ sentiment: 'negative' })} />
      <KpiCard label="Response rate" value={fmt.percent(stats.rate, 0)} icon={TimerReset} loading={loading} hint="replied ÷ needing a reply" />
    </div>
  )
}

export function VolumeChart({ comments, loading }: { comments: Comment[]; loading: boolean }) {
  const c = useChartColors()
  const data = useMemo(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const days = Array.from({ length: DAYS }, (_, i) => {
      const d = new Date(today)
      d.setDate(d.getDate() - (DAYS - 1 - i))
      return { key: d.toDateString(), label: fmt.date(d.toISOString(), 'd MMM'), replied: 0, waiting: 0 }
    })
    const idx = new Map(days.map((d, i) => [d.key, i]))
    for (const cm of comments) {
      if (cm.parent_id || (cm.status !== 'replied' && cm.status !== 'unreplied')) continue
      const i = idx.get(new Date(cm.created_at).toDateString())
      if (i == null) continue
      if (cm.status === 'replied') days[i].replied++
      else days[i].waiting++
    }
    return days
  }, [comments])

  return (
    <ChartCard
      title="Comments per day"
      description={`Last ${DAYS} days, by reply status`}
      height={220}
      legend={<ChartLegend items={[{ label: 'Replied', color: c.series[0] }, { label: 'Awaiting reply', color: c.series[1] }]} />}
    >
      {loading ? (
        <Skeleton className="h-full w-full" />
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid stroke={c.grid} vertical={false} />
            <XAxis dataKey="label" {...axisProps(c)} interval="preserveStartEnd" minTickGap={16} />
            <YAxis {...axisProps(c)} allowDecimals={false} width={40} />
            <RTooltip cursor={{ fill: c.grid, opacity: 0.4 }} content={<ChartTooltip />} />
            <Bar dataKey="replied" name="Replied" stackId="s" fill={c.series[0]} maxBarSize={22} />
            <Bar dataKey="waiting" name="Awaiting reply" stackId="s" fill={c.series[1]} radius={[4, 4, 0, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  )
}

export function SentimentBreakdown({ counts, active, onPick, loading }: { counts: Record<Sentiment, number>; active: Sentiment | 'all'; onPick: (s: Sentiment | 'all') => void; loading: boolean }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sentiment</CardTitle>
      </CardHeader>
      <CardContent className="space-y-1">
        {loading
          ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-8 w-full" />)
          : SENTIMENTS.map((s) => {
              const Icon = s.icon
              const n = counts[s.value] ?? 0
              const on = active === s.value
              return (
                <button
                  key={s.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onPick(on ? 'all' : s.value)}
                  className={cn('w-full rounded-lg px-2 py-1.5 text-left transition hover:bg-muted', on && 'bg-primary-soft hover:bg-primary-soft')}
                >
                  <div className="flex items-center gap-2 text-sm">
                    <Icon className="size-4 text-muted-foreground" aria-hidden />
                    <span className="flex-1 font-medium">{s.label}</span>
                    <span className="tabular-nums text-muted-foreground">{n} · {fmt.percent(n / total, 0)}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${(n / total) * 100}%` }} />
                  </div>
                </button>
              )
            })}
      </CardContent>
    </Card>
  )
}
