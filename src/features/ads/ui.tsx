// Small building blocks shared by Ads Manager and Analytics: platform icon, date range picker,
// trend chart with an optional previous-period ghost line, and a KPI delta helper.

import { CalendarRange, Check } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AD_PLATFORMS, type AdPlatform } from '@shared/channels.ts'
import { axisProps, ChartTooltip, useChartColors } from '@/components/charts'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/overlays'
import { Field, Input } from '@/components/ui/primitives'
import { Segmented } from '@/components/ui/form-controls'
import { cn } from '@/lib/utils'
import { dayLabel, presetRange, rangeLabel, todayIso, type DateRange, type RangePreset } from './lib'

// ─── Platform icon ─────────────────────────────────────────────────────────
const GLYPH: Record<AdPlatform, string> = { meta: '∞', google: 'G', tiktok: '♪', linkedin: 'in' }

export function PlatformIcon({ platform, size = 24, className }: { platform: AdPlatform; size?: number; className?: string }) {
  const def = AD_PLATFORMS[platform]
  return (
    <span
      role="img"
      aria-label={def.label}
      className={cn('inline-flex shrink-0 items-center justify-center rounded-[28%] font-extrabold leading-none', className)}
      style={{ width: size, height: size, background: def.colour, color: def.onColour, fontSize: size * (platform === 'meta' ? 0.62 : 0.5) }}
    >
      {GLYPH[platform]}
    </span>
  )
}

export function PlatformLabel({ platform, className }: { platform: AdPlatform; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 whitespace-nowrap', className)}>
      <PlatformIcon platform={platform} size={20} />
      <span className="text-sm">{AD_PLATFORMS[platform].label}</span>
    </span>
  )
}

// ─── Date range ────────────────────────────────────────────────────────────
export interface RangeState {
  preset: RangePreset
  range: DateRange
}

export function useRangeState(initial: RangePreset = 30) {
  const [state, setState] = useState<RangeState>(() => ({ preset: initial, range: presetRange(initial === 'custom' ? 30 : initial) }))
  return [state, setState] as const
}

export function DateRangePicker({ value, onChange, className }: { value: RangeState; onChange: (v: RangeState) => void; className?: string }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<DateRange>(value.range)
  const valid = draft.from && draft.to && draft.from <= draft.to
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <Segmented<string>
        size="sm"
        value={String(value.preset)}
        onChange={(v) => v !== 'custom' && onChange({ preset: Number(v) as 7 | 14 | 30, range: presetRange(Number(v)) })}
        options={[
          { value: '7', label: '7 days' },
          { value: '14', label: '14 days' },
          { value: '30', label: '30 days' },
        ]}
      />
      <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) setDraft(value.range) }}>
        <PopoverTrigger asChild>
          <Button variant={value.preset === 'custom' ? 'soft' : 'outline'} size="sm" aria-label="Custom date range">
            <CalendarRange />
            <span className="hidden sm:inline">{value.preset === 'custom' ? rangeLabel(value.range) : 'Custom'}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 space-y-3">
          <div className="text-sm font-semibold">Custom range</div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="From" htmlFor="range-from">
              <Input id="range-from" type="date" max={todayIso()} value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
            </Field>
            <Field label="To" htmlFor="range-to">
              <Input id="range-to" type="date" max={todayIso()} value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
            </Field>
          </div>
          {!valid && <p className="text-xs text-[#a3271e] dark:text-[#ff9b92]">The start date must be on or before the end date.</p>}
          <Button size="sm" className="w-full" disabled={!valid} onClick={() => { onChange({ preset: 'custom', range: draft }); setOpen(false) }}>
            <Check /> Apply range
          </Button>
        </PopoverContent>
      </Popover>
    </div>
  )
}

// ─── Trend chart ───────────────────────────────────────────────────────────
export interface TrendSeries {
  key: string
  name: string
  color: string
}

/**
 * Time-series chart on one y-axis. `data` rows have a `date` field plus a value per series key.
 * `ghost` (optional) is the previous-period values for the first series, drawn as a dashed line.
 */
export function TrendChart({
  data, series, kind = 'line', stacked, format = (v) => v.toLocaleString('en-AU'), ghost, height = '100%',
}: {
  data: Record<string, number | string>[]
  series: TrendSeries[]
  kind?: 'line' | 'bar' | 'area'
  stacked?: boolean
  format?: (v: number) => string
  ghost?: boolean
  height?: number | `${number}%`
}) {
  const c = useChartColors()
  const common = (
    <>
      <CartesianGrid stroke={c.grid} vertical={false} />
      <XAxis dataKey="date" {...axisProps(c)} tickFormatter={(d) => dayLabel(String(d))} minTickGap={24} />
      <YAxis {...axisProps(c)} width={52} tickFormatter={(v) => format(Number(v))} allowDecimals={false} />
      <Tooltip cursor={kind === 'bar' ? { fill: c.grid, opacity: 0.4 } : { stroke: c.axis, strokeDasharray: '3 3' }} content={<ChartTooltip formatter={(v) => format(v)} labelFormatter={(l) => dayLabel(String(l))} />} />
    </>
  )
  const ghostLine = ghost && <Line type="monotone" dataKey="__prev" name="Previous period" stroke={c.axis} strokeDasharray="4 4" strokeWidth={1.5} dot={false} isAnimationActive={false} />
  return (
    <ResponsiveContainer width="100%" height={height}>
      {kind === 'bar' ? (
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="22%">
          {common}
          {series.map((s, i) => (
            <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} stackId={stacked ? 'a' : undefined} radius={!stacked || i === series.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]} maxBarSize={36} />
          ))}
        </BarChart>
      ) : kind === 'area' ? (
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          {common}
          {series.map((s) => (
            <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} fill={s.color} fillOpacity={0.12} strokeWidth={2} stackId={stacked ? 'a' : undefined} dot={false} activeDot={{ r: 4 }} />
          ))}
          {ghostLine}
        </AreaChart>
      ) : (
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          {common}
          {series.map((s) => (
            <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
          ))}
          {ghostLine}
        </LineChart>
      )}
    </ResponsiveContainer>
  )
}

/** Categorical bar chart: one bar per entity, each bar wearing its entity colour. */
export function CategoryBars({ data, format = (v) => v.toLocaleString('en-AU'), layout = 'vertical', height = '100%', name = 'Value' }: {
  data: { label: string; value: number; color: string }[]
  format?: (v: number) => string
  layout?: 'vertical' | 'horizontal'
  height?: number | `${number}%`
  name?: string
}) {
  const c = useChartColors()
  const rows = useMemo(() => data.map((d) => ({ ...d, [name]: d.value })), [data, name])
  if (layout === 'horizontal') {
    return (
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 0 }}>
          <CartesianGrid stroke={c.grid} horizontal={false} />
          <XAxis type="number" {...axisProps(c)} tickFormatter={(v) => format(Number(v))} />
          <YAxis type="category" dataKey="label" {...axisProps(c)} width={130} />
          <Tooltip cursor={{ fill: c.grid, opacity: 0.4 }} content={<ChartTooltip formatter={(v) => format(v)} />} />
          <Bar dataKey={name} radius={[0, 4, 4, 0]} maxBarSize={22} shape={(p: any) => <path d={roundedRight(p.x, p.y, p.width, p.height, 4)} fill={p.payload.color} />} />
        </BarChart>
      </ResponsiveContainer>
    )
  }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={c.grid} vertical={false} />
        <XAxis dataKey="label" {...axisProps(c)} interval={0} tick={{ fill: c.axis, fontSize: 11 }} />
        <YAxis {...axisProps(c)} width={52} tickFormatter={(v) => format(Number(v))} />
        <Tooltip cursor={{ fill: c.grid, opacity: 0.4 }} content={<ChartTooltip formatter={(v) => format(v)} />} />
        <Bar dataKey={name} maxBarSize={44} shape={(p: any) => <path d={roundedTop(p.x, p.y, p.width, p.height, 4)} fill={p.payload.color} />} />
      </BarChart>
    </ResponsiveContainer>
  )
}

function roundedTop(x: number, y: number, w: number, h: number, r: number) {
  if (h <= 0 || w <= 0) return ''
  const rr = Math.min(r, w / 2, h)
  return `M${x},${y + h} L${x},${y + rr} Q${x},${y} ${x + rr},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h} Z`
}

function roundedRight(x: number, y: number, w: number, h: number, r: number) {
  if (h <= 0 || w <= 0) return ''
  const rr = Math.min(r, h / 2, w)
  return `M${x},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h - rr} Q${x + w},${y + h} ${x + w - rr},${y + h} L${x},${y + h} Z`
}
