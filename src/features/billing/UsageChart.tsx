import { BarChart3 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartCard, ChartLegend, ChartTooltip, axisProps, useChartColors } from '@/components/charts'
import { EmptyState } from '@/components/common'
import { Segmented } from '@/components/ui/form-controls'
import { fmt } from '@/lib/utils'
import { formatLimit, METRIC_META, type Limits } from './catalogue'
import { MONTHS_BACK, type MonthPoint } from './useBillingData'

type ChartMetric = 'ai_conversations' | 'voice_minutes' | 'scheduled_posts'
// Colour follows the metric (fixed order from the categorical palette).
const COLOUR_INDEX: Record<ChartMetric, number> = { ai_conversations: 0, voice_minutes: 1, scheduled_posts: 2 }

export function UsageChart({ series, limits, loading }: { series: MonthPoint[] | undefined; limits: Limits | undefined; loading: boolean }) {
  const c = useChartColors()
  const [metric, setMetric] = useState<ChartMetric>('ai_conversations')
  const colour = c.series[COLOUR_INDEX[metric]]
  const limit = limits?.[metric]
  const hasData = !!series?.some((p) => p[metric] > 0)
  const monthsWithData = series?.filter((p) => p[metric] > 0).length ?? 0
  const peak = Math.max(0, ...(series ?? []).map((p) => p[metric]))
  // Only draw the allowance line when usage is close enough for it to be meaningful; otherwise it flattens the bars.
  const showLimit = limit != null && Number.isFinite(limit) && peak >= limit * 0.5
  const label = METRIC_META[metric].short

  return (
    <ChartCard
      title="Usage over time"
      description={`Last ${MONTHS_BACK} months${limit != null ? ` · plan allowance ${formatLimit(limit)} per month` : ''}${hasData && monthsWithData < 2 ? ' · history builds up as each month closes' : ''}`}
      actions={
        <Segmented
          size="sm"
          value={metric}
          onChange={setMetric}
          options={[{ value: 'ai_conversations', label: 'AI' }, { value: 'voice_minutes', label: 'Voice' }, { value: 'scheduled_posts', label: 'Posts' }]}
        />
      }
      legend={
        <ChartLegend items={[{ label, color: colour }, ...(showLimit ? [{ label: 'Plan allowance', color: c.axis }] : [])]} />
      }
      height={260}
    >
      {loading ? (
        <div className="flex h-full items-end gap-3 px-3 pb-2">
          {[40, 65, 50, 80, 55, 70].map((h, i) => <div key={i} aria-hidden className="skeleton flex-1 rounded-lg" style={{ height: `${h}%` }} />)}
        </div>
      ) : !hasData ? (
        <EmptyState
          compact
          icon={BarChart3}
          title={`No ${label.toLowerCase()} yet`}
          description="Usage appears here as your team and AI agents get to work."
          action={<Link className="text-sm font-medium text-[#2b6cb0] hover:underline dark:text-accent" to={metric === 'voice_minutes' ? '/voice' : metric === 'scheduled_posts' ? '/publisher' : '/ai-agents'}>Get started</Link>}
        />
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={series} margin={{ top: 12, right: 12, left: -8, bottom: 0 }} barCategoryGap="28%">
            <CartesianGrid stroke={c.grid} vertical={false} />
            <XAxis dataKey="label" {...axisProps(c)} />
            <YAxis {...axisProps(c)} allowDecimals={false} tickFormatter={(v: number) => fmt.compact(v)} width={48} />
            <Tooltip cursor={{ fill: c.grid, opacity: 0.4 }} content={<ChartTooltip formatter={(v) => fmt.number(v)} />} />
            {showLimit && (
              <ReferenceLine y={limit} stroke={c.axis} strokeDasharray="4 4" strokeWidth={1.5} ifOverflow="extendDomain" />
            )}
            <Bar dataKey={metric} name={label} fill={colour} radius={[4, 4, 0, 0]} maxBarSize={40} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  )
}
