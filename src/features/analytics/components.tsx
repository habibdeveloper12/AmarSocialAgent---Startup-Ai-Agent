// Building blocks shared by every Analytics tab: KPI row, chart card with loading/empty states,
// a simple sortable-free data table and the report helpers that feed CSV export.

import { motion } from 'framer-motion'
import { BarChart3, type LucideIcon } from 'lucide-react'
import type * as React from 'react'
import { ChartCard, ChartLegend, useChartColors } from '@/components/charts'
import { EmptyState, KpiCard } from '@/components/common'
import { Card, Skeleton } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import { useAnalytics, type ReportKpi, type ReportTable } from './context'
import { delta } from './lib'

// ─── KPIs ───────────────────────────────────────────────────────────────────
export interface KpiDef {
  label: string
  current: number
  previous: number
  format: (n: number) => string
  icon: LucideIcon
  /** true when lower is better (response time, CPL) */
  invert?: boolean
  /** Show "—" instead of the formatted value (e.g. no denominator) */
  empty?: boolean
}

export function KpiRow({ items, loading }: { items: KpiDef[]; loading?: boolean }) {
  const { compare } = useAnalytics()
  return (
    <div className={cn('grid grid-cols-2 gap-3', items.length >= 5 ? 'lg:grid-cols-5 max-lg:[&>*:last-child:nth-child(odd)]:col-span-2' : 'lg:grid-cols-4')}>
      {items.map((k, i) => (
        <motion.div key={k.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
          <KpiCard
            label={k.label}
            value={k.empty ? '—' : k.format(k.current)}
            delta={compare ? delta(k.current, k.previous) : undefined}
            deltaLabel={`vs ${k.format(k.previous)} previous`}
            hint={compare ? 'No data in the previous period' : 'Comparison off'}
            icon={k.icon}
            loading={loading}
            invertDelta={k.invert}
          />
        </motion.div>
      ))}
    </div>
  )
}

export const kpiReport = (items: KpiDef[]): ReportKpi[] =>
  items.map((k) => ({ label: k.label, current: k.empty ? '—' : k.format(k.current), previous: k.format(k.previous) }))

// ─── Charts ─────────────────────────────────────────────────────────────────
export function ChartBox({ title, description, loading, empty, legend, children, height = 260, className }: {
  title: string
  description?: React.ReactNode
  loading?: boolean
  empty?: boolean
  legend?: React.ReactNode
  children: React.ReactNode
  height?: number
  className?: string
}) {
  return (
    <ChartCard title={title} description={description} legend={!loading && !empty ? legend : undefined} height={height} className={cn('break-inside-avoid', className)}>
      {loading ? (
        <Skeleton className="size-full" />
      ) : empty ? (
        <div className="flex size-full items-center justify-center">
          <EmptyState compact icon={BarChart3} title="No data in this period" description="Try a longer date range." />
        </div>
      ) : (
        children
      )}
    </ChartCard>
  )
}

/** Legend for a single series trend with the previous-period ghost line. */
export function GhostLegend({ label, color }: { label: string; color?: string }) {
  const c = useChartColors()
  const { compare } = useAnalytics()
  if (!compare) return null
  return <ChartLegend items={[{ label, color: color ?? c.series[0] }, { label: 'Previous period (dashed)', color: c.axis }]} />
}

// ─── Table ──────────────────────────────────────────────────────────────────
export interface Column<T> {
  header: string
  align?: 'left' | 'right'
  cell: (row: T) => React.ReactNode
  /** Plain value for CSV (defaults to the cell when it is a string/number) */
  csv?: (row: T) => string | number | null | undefined
  className?: string
}

export function DataTable<T>({ title, description, columns, rows, rowKey, loading, emptyTitle, emptyDescription, emptyAction, emptyIcon = BarChart3 }: {
  title: string
  description?: React.ReactNode
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  loading?: boolean
  emptyTitle: string
  emptyDescription?: string
  emptyAction?: React.ReactNode
  emptyIcon?: LucideIcon
}) {
  return (
    <Card className="break-inside-avoid">
      <div className="px-5 pb-3 pt-5">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {description && <p className="mt-1 text-[13px] text-muted-foreground">{description}</p>}
      </div>
      {loading ? (
        <div className="space-y-2 px-5 pb-5">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-9" />)}</div>
      ) : rows.length === 0 ? (
        <EmptyState compact icon={emptyIcon} title={emptyTitle} description={emptyDescription} action={emptyAction} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-160 text-sm">
            <thead>
              <tr className="border-y border-border/70 bg-muted/40 text-xs text-muted-foreground">
                {columns.map((col) => (
                  <th key={col.header} scope="col" className={cn('whitespace-nowrap px-4 py-2.5 font-medium first:pl-5 last:pr-5', col.align === 'right' ? 'text-right' : 'text-left')}>
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={rowKey(r)} className="border-b border-border/50 last:border-0 hover:bg-muted/30">
                  {columns.map((col) => (
                    <td key={col.header} className={cn('px-4 py-2.5 first:pl-5 last:pr-5', col.align === 'right' ? 'text-right tabular-nums' : 'text-left', col.className)}>
                      {col.cell(r)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

export function tableReport<T>(title: string, columns: Column<T>[], rows: T[]): ReportTable {
  return {
    title,
    head: columns.map((c) => c.header),
    rows: rows.map((r) => columns.map((c) => {
      if (c.csv) return c.csv(r)
      const v = c.cell(r)
      return typeof v === 'string' || typeof v === 'number' ? v : ''
    })),
  }
}

/** Two-column chart grid. */
export const ChartGrid = ({ children }: { children: React.ReactNode }) => <div className="grid gap-4 lg:grid-cols-2">{children}</div>
