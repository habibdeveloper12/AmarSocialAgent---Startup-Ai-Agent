// Chart conventions (from the dataviz method):
//  - categorical colours come from useChartColors() in fixed order, never cycled; colour follows the entity
//  - one y-axis per chart (never dual-axis) — compare different measures in separate charts
//  - thin marks: 2px lines, bars with 4px rounded data-ends, recessive grid/axes
//  - every chart has a hover tooltip; ≥2 series always show a legend
//  - text (axis, labels, legend) uses text tokens, never the series colour

import type * as React from 'react'
import { useEffect, useState } from 'react'
import { useTheme } from '@/app/theme'
import { cn } from '@/lib/utils'
import { Card, CardDescription, CardHeader, CardTitle } from './ui/primitives'

export interface ChartColors {
  series: string[]
  grid: string
  axis: string
  surface: string
  text: string
}

function read(): ChartColors {
  const s = getComputedStyle(document.documentElement)
  const v = (n: string) => s.getPropertyValue(n).trim()
  return {
    series: [1, 2, 3, 4, 5, 6].map((i) => v(`--chart-${i}`)),
    grid: v('--chart-grid'),
    axis: v('--chart-axis'),
    surface: v('--surface'),
    text: v('--foreground'),
  }
}

export function useChartColors(): ChartColors {
  const { resolved } = useTheme()
  const [c, setC] = useState<ChartColors>(read)
  useEffect(() => setC(read()), [resolved])
  return c
}

/** Standard axis props for Recharts. */
export function axisProps(c: ChartColors) {
  return {
    stroke: c.grid,
    tick: { fill: c.axis, fontSize: 11 },
    tickLine: false,
    axisLine: false,
  } as const
}

export function ChartTooltip({ active, payload, label, formatter, labelFormatter }: {
  active?: boolean
  payload?: { name: string; value: number; color: string; dataKey: string }[]
  label?: string | number
  formatter?: (v: number, name: string) => React.ReactNode
  labelFormatter?: (l: string | number) => React.ReactNode
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="glass min-w-36 rounded-xl border border-border/60 px-3 py-2 text-xs shadow-lift">
      {label != null && <div className="mb-1.5 font-semibold text-foreground">{labelFormatter ? labelFormatter(label) : label}</div>}
      <div className="space-y-1">
        {payload.map((p) => (
          <div key={p.dataKey} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <span className="size-2.5 rounded-[3px]" style={{ background: p.color }} />
              {p.name}
            </span>
            <span className="font-semibold tabular-nums text-foreground">{formatter ? formatter(p.value, p.name) : p.value.toLocaleString('en-AU')}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function ChartLegend({ items, className }: { items: { label: string; color: string }[]; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground', className)}>
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  )
}

export function ChartCard({ title, description, actions, children, className, legend, height = 260 }: {
  title: string
  description?: React.ReactNode
  actions?: React.ReactNode
  legend?: React.ReactNode
  children: React.ReactNode
  className?: string
  height?: number
}) {
  return (
    <Card className={cn('flex flex-col', className)}>
      <CardHeader>
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {actions}
      </CardHeader>
      {legend && <div className="px-5 pb-2">{legend}</div>}
      <div className="px-3 pb-4" style={{ height }}>
        {children}
      </div>
    </Card>
  )
}
