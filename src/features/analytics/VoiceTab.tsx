// /analytics/voice — call volume, answer rate, talk time and outcomes for AI voice agents and the team.

import { CalendarCheck, Clock, Phone, PhoneIncoming, Timer } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { f } from '@shared/db.ts'
import type { Call } from '@shared/types.ts'
import { ChartLegend, useChartColors } from '@/components/charts'
import { ErrorState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { useList } from '@/data/hooks'
import { fmt } from '@/lib/utils'
import { CategoryBars, TrendChart } from '../ads/ui'
import { ChartBox, ChartGrid, DataTable, GhostLegend, KpiRow, kpiReport, tableReport, type Column, type KpiDef } from './components'
import { useAnalytics, useRegisterReport } from './context'
import { humanise, money2, pct, perDay, ratio, startIso, trendRows, within } from './lib'

const USE_CASE: Record<Call['use_case'], string> = {
  inbound: 'Inbound calls',
  missed_call_callback: 'Missed-call callback',
  speed_to_lead: 'Speed to lead',
  outbound: 'Outbound campaigns',
  manual: 'Manual (softphone)',
}
const OUTCOME: Record<string, string> = {
  booked: 'Booked', qualified: 'Qualified', callback: 'Callback requested', not_interested: 'Not interested',
  voicemail: 'Voicemail', transferred: 'Transferred to team', no_answer: 'No answer', resolved: 'Resolved',
}

interface UseCaseRow {
  id: string
  label: string
  calls: number
  answered: number
  talk: number
  booked: number
  cost: number
}

const COLUMNS: Column<UseCaseRow>[] = [
  { header: 'Use case', cell: (r) => <span className="whitespace-nowrap font-medium">{r.label}</span>, csv: (r) => r.label },
  { header: 'Calls', align: 'right', cell: (r) => fmt.number(r.calls), csv: (r) => r.calls },
  { header: 'Answered', align: 'right', cell: (r) => fmt.number(r.answered), csv: (r) => r.answered },
  { header: 'Answer rate', align: 'right', cell: (r) => pct(ratio(r.answered, r.calls)), csv: (r) => (ratio(r.answered, r.calls) * 100).toFixed(1) + '%' },
  { header: 'Talk time', align: 'right', cell: (r) => fmt.duration(r.talk), csv: (r) => r.talk },
  { header: 'Avg length', align: 'right', cell: (r) => (r.answered ? fmt.duration(Math.round(r.talk / r.answered)) : '—'), csv: (r) => (r.answered ? Math.round(r.talk / r.answered) : '') },
  { header: 'Booked', align: 'right', cell: (r) => fmt.number(r.booked), csv: (r) => r.booked },
  { header: 'Cost', align: 'right', cell: (r) => money2(r.cost), csv: (r) => r.cost.toFixed(2) },
]

const finished = (x: Call) => x.status !== 'ringing' && x.status !== 'in_progress'
const answered = (x: Call) => x.status === 'completed'
const minFmt = (v: number) => `${fmt.number(v)}m`

export function VoiceTab() {
  const { range, prev, fetchFrom, compare } = useAnalytics()
  const navigate = useNavigate()
  const c = useChartColors()
  const calls = useList('calls', { filters: [f.gte('started_at', startIso(fetchFrom))] })
  const loading = calls.isLoading

  const data = useMemo(() => {
    const all = calls.data ?? []
    const stats = (r: typeof range) => {
      const list = within(all, r, (x) => x.started_at)
      const done = list.filter(finished)
      const ans = list.filter(answered)
      const talk = ans.reduce((s, x) => s + x.duration_sec, 0)
      return { list, done, ans, talk, answerRate: ratio(ans.length, done.length), avgLen: ans.length ? talk / ans.length : 0, booked: list.filter((x) => x.outcome === 'booked').length }
    }
    const cur = stats(range)
    const before = stats(prev)
    const kpis: KpiDef[] = [
      { label: 'Calls', current: cur.list.length, previous: before.list.length, format: fmt.number, icon: Phone },
      { label: 'Answer rate', current: cur.answerRate, previous: before.answerRate, format: pct, icon: PhoneIncoming, empty: !cur.done.length },
      { label: 'Talk time', current: cur.talk, previous: before.talk, format: (n) => fmt.duration(Math.round(n)), icon: Clock },
      { label: 'Avg call length', current: cur.avgLen, previous: before.avgLen, format: (n) => fmt.duration(Math.round(n)), icon: Timer, empty: !cur.ans.length },
      { label: 'Appointments booked', current: cur.booked, previous: before.booked, format: fmt.number, icon: CalendarCheck },
    ]

    const daily = trendRows(range, {
      answered: perDay(cur.ans, range, (x) => x.started_at),
      missed: perDay(cur.done.filter((x) => !answered(x)), range, (x) => x.started_at),
    })
    const talk = trendRows(
      range,
      { talk: perDay(cur.ans, range, (x) => x.started_at, (x) => x.duration_sec / 60) },
      compare ? perDay(before.ans, prev, (x) => x.started_at, (x) => x.duration_sec / 60) : undefined,
      1,
    )
    const outcomes = new Map<string, number>()
    for (const x of cur.list) if (x.outcome) outcomes.set(x.outcome, (outcomes.get(x.outcome) ?? 0) + 1)
    const outcomeRows = [...outcomes.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: OUTCOME[k] ?? humanise(k), value: v, color: c.series[0] }))

    const byUse = new Map<string, UseCaseRow>()
    for (const x of cur.list) {
      const row = byUse.get(x.use_case) ?? { id: x.use_case, label: USE_CASE[x.use_case] ?? humanise(x.use_case), calls: 0, answered: 0, talk: 0, booked: 0, cost: 0 }
      row.calls++
      if (answered(x)) { row.answered++; row.talk += x.duration_sec }
      if (x.outcome === 'booked') row.booked++
      row.cost += x.cost
      byUse.set(x.use_case, row)
    }
    const useRows = [...byUse.values()].sort((a, b) => b.calls - a.calls)
    return { kpis, daily, talk, outcomeRows, useRows, hasCalls: cur.list.length > 0 }
  }, [calls.data, range, prev, compare, c])

  const report = useMemo(() => (loading ? null : { tab: 'Voice', kpis: kpiReport(data.kpis), tables: [tableReport('Calls by use case', COLUMNS, data.useRows)] }), [loading, data])
  useRegisterReport(report)

  if (calls.error) return <ErrorState error={calls.error} onRetry={() => calls.refetch()} />

  return (
    <div className="space-y-6">
      <KpiRow items={data.kpis} loading={loading} />
      <ChartGrid>
        <ChartBox
          title="Calls per day"
          description="Stacked — total height is the day’s finished calls"
          loading={loading}
          empty={!data.hasCalls}
          legend={<ChartLegend items={[{ label: 'Answered', color: c.series[0] }, { label: 'Missed or voicemail', color: c.series[1] }]} />}
        >
          <TrendChart kind="bar" stacked data={data.daily} series={[{ key: 'answered', name: 'Answered', color: c.series[0] }, { key: 'missed', name: 'Missed or voicemail', color: c.series[1] }]} format={fmt.number} />
        </ChartBox>
        <ChartBox title="Talk time" description="Minutes on answered calls per day" loading={loading} empty={!data.hasCalls} legend={<GhostLegend label="Talk time" />}>
          <TrendChart kind="area" data={data.talk} series={[{ key: 'talk', name: 'Talk time', color: c.series[0] }]} ghost={compare} format={minFmt} />
        </ChartBox>
        <ChartBox title="Call outcomes" description="What happened on each call" loading={loading} empty={!data.outcomeRows.length} height={Math.max(180, data.outcomeRows.length * 34 + 30)}>
          <CategoryBars layout="horizontal" name="Calls" format={fmt.number} data={data.outcomeRows} />
        </ChartBox>
        <ChartBox title="Calls by use case" description="Where calls came from" loading={loading} empty={!data.useRows.length} height={Math.max(180, data.useRows.length * 34 + 30)}>
          <CategoryBars layout="horizontal" name="Calls" format={fmt.number} data={data.useRows.map((r) => ({ label: r.label, value: r.calls, color: c.series[0] }))} />
        </ChartBox>
      </ChartGrid>
      <DataTable
        title="Performance by use case"
        columns={COLUMNS}
        rows={data.useRows}
        rowKey={(r) => r.id}
        loading={loading}
        emptyIcon={Phone}
        emptyTitle="No calls in this period"
        emptyDescription="Set up a voice agent and phone number to start answering calls with AI."
        emptyAction={<Button size="sm" onClick={() => navigate('/voice')}>Set up voice</Button>}
      />
    </div>
  )
}
