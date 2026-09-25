// Analytics module state: the shared date range, the "compare to previous period" switch and a
// registry through which the active tab hands its KPIs and tables to the CSV exporter.

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { presetRange, previousRange, type DateRange } from './lib'

export type Preset = 7 | 14 | 30 | 90 | 'custom'

export interface ReportKpi {
  label: string
  current: string
  previous?: string
}
export interface ReportTable {
  title: string
  head: string[]
  rows: (string | number | null | undefined)[][]
}
export interface TabReport {
  tab: string
  kpis: ReportKpi[]
  tables: ReportTable[]
}

interface Ctx {
  preset: Preset
  range: DateRange
  prev: DateRange
  /** Start of the data window to fetch (previous period start). */
  fetchFrom: string
  compare: boolean
  setPreset: (p: Exclude<Preset, 'custom'>) => void
  setCustom: (r: DateRange) => void
  setCompare: (v: boolean) => void
  reportRef: React.RefObject<TabReport | null>
}

const AnalyticsCtx = createContext<Ctx | null>(null)

export function AnalyticsProvider({ children }: { children: ReactNode }) {
  const [preset, setPresetState] = useState<Preset>(14)
  const [range, setRange] = useState<DateRange>(() => presetRange(14))
  const [compare, setCompare] = useState(true)
  const reportRef = useRef<TabReport | null>(null)
  const value = useMemo<Ctx>(() => {
    const prev = previousRange(range)
    return {
      preset, range, prev, fetchFrom: prev.from, compare, setCompare, reportRef,
      setPreset: (p) => { setPresetState(p); setRange(presetRange(p)) },
      setCustom: (r) => { setPresetState('custom'); setRange(r) },
    }
  }, [preset, range, compare])
  return <AnalyticsCtx.Provider value={value}>{children}</AnalyticsCtx.Provider>
}

export function useAnalytics() {
  const c = useContext(AnalyticsCtx)
  if (!c) throw new Error('useAnalytics outside AnalyticsProvider')
  return c
}

/** Register the active tab's report for CSV export. Pass null while loading. */
export function useRegisterReport(report: TabReport | null) {
  const { reportRef } = useAnalytics()
  useEffect(() => {
    reportRef.current = report
    return () => {
      if (reportRef.current === report) reportRef.current = null
    }
  }, [report, reportRef])
}
