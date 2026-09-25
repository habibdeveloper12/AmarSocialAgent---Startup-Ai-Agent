import { PieChart } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Call, CallOutcome } from '@shared/types.ts'
import { EmptyState } from '@/components/common'
import { axisProps, ChartCard, ChartTooltip, useChartColors } from '@/components/charts'
import { Skeleton } from '@/components/ui/primitives'
import { OUTCOMES } from '../lib'

/** Single-series horizontal bar chart of call outcomes. */
export function CallsByOutcome({ calls, loading }: { calls: Call[]; loading: boolean }) {
  const c = useChartColors()
  const rows = (Object.keys(OUTCOMES) as CallOutcome[])
    .map((k) => ({ label: OUTCOMES[k].label, calls: calls.filter((x) => x.outcome === k).length }))
    .filter((r) => r.calls > 0)
    .sort((a, b) => b.calls - a.calls)

  return (
    <ChartCard title="Call outcomes" description="Last 14 days" height={280}>
      {loading ? (
        <Skeleton className="h-full w-full" />
      ) : !rows.length ? (
        <EmptyState compact icon={PieChart} title="No outcomes yet" description="Outcomes appear once calls are completed." />
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 0 }}>
            <CartesianGrid stroke={c.grid} horizontal={false} />
            <XAxis type="number" {...axisProps(c)} allowDecimals={false} />
            <YAxis type="category" dataKey="label" {...axisProps(c)} width={100} />
            <Tooltip cursor={{ fill: c.grid, opacity: 0.4 }} content={<ChartTooltip />} />
            <Bar dataKey="calls" name="Calls" fill={c.series[0]} radius={[0, 4, 4, 0]} maxBarSize={20} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  )
}
