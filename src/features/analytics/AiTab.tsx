// /analytics/ai — how well the AI agents resolve conversations, when they hand off, and the leads they qualify.

import { Bot, Gauge, Handshake, Sparkles, UserCheck } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { f } from '@shared/db.ts'
import type { AiAgent } from '@shared/types.ts'
import { ChartLegend, useChartColors } from '@/components/charts'
import { ErrorState, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { useList } from '@/data/hooks'
import { fmt } from '@/lib/utils'
import { CategoryBars, TrendChart } from '../ads/ui'
import { ChartBox, ChartGrid, DataTable, KpiRow, kpiReport, tableReport, type Column, type KpiDef } from './components'
import { useAnalytics, useRegisterReport } from './context'
import { avg, daysIn, humanise, pct, perDay, ratio, startIso, trendRows, within } from './lib'

interface AgentRow {
  agent: AiAgent
  conversations: number
  handoffs: number
  handoffRate: number
  confidence: number
  helpful: number
  rated: number
  qualified: number
}

const COLUMNS: Column<AgentRow>[] = [
  { header: 'AI agent', cell: (r) => <span className="inline-flex items-center gap-2 whitespace-nowrap font-medium"><span aria-hidden>{r.agent.avatar}</span>{r.agent.name}</span>, csv: (r) => r.agent.name },
  { header: 'Status', cell: (r) => <StatusBadge status={r.agent.status} />, csv: (r) => r.agent.status },
  { header: 'Conversations', align: 'right', cell: (r) => fmt.number(r.conversations), csv: (r) => r.conversations },
  { header: 'Handoffs', align: 'right', cell: (r) => fmt.number(r.handoffs), csv: (r) => r.handoffs },
  { header: 'Handoff rate', align: 'right', cell: (r) => (r.conversations ? pct(r.handoffRate) : '—'), csv: (r) => (r.handoffRate * 100).toFixed(1) + '%' },
  { header: 'Avg confidence', align: 'right', cell: (r) => (r.confidence ? pct(r.confidence) : '—'), csv: (r) => (r.confidence * 100).toFixed(1) + '%' },
  { header: 'Rated helpful', align: 'right', cell: (r) => (r.rated ? pct(ratio(r.helpful, r.rated)) : '—'), csv: (r) => (r.rated ? (ratio(r.helpful, r.rated) * 100).toFixed(1) + '%' : '') },
  { header: 'Qualified leads', align: 'right', cell: (r) => fmt.number(r.qualified), csv: (r) => r.qualified },
  { header: 'CSAT', align: 'right', cell: (r) => (r.agent.stats.csat ? r.agent.stats.csat.toFixed(1) : '—'), csv: (r) => r.agent.stats.csat },
]

const RULE_LABEL: Record<string, string> = {
  human_request: 'Asked for a person',
  confidence: 'Low AI confidence',
  keyword: 'Handoff keyword',
  flow: 'Flow handoff step',
  lead_score: 'Hot lead',
  business_hours: 'Business hours rule',
}

const BUCKETS = [
  { label: '<50%', min: 0, max: 0.5 },
  { label: '50–60%', min: 0.5, max: 0.6 },
  { label: '60–70%', min: 0.6, max: 0.7 },
  { label: '70–80%', min: 0.7, max: 0.8 },
  { label: '80–90%', min: 0.8, max: 0.9 },
  { label: '90%+', min: 0.9, max: 1.01 },
]

export function AiTab() {
  const { range, prev, fetchFrom } = useAnalytics()
  const navigate = useNavigate()
  const c = useChartColors()
  const since = startIso(fetchFrom)
  const agents = useList('ai_agents')
  const aiMessages = useList('messages', { filters: [f.eq('sender_type', 'ai'), f.gte('created_at', since)] })
  const logs = useList('ai_logs', { filters: [f.gte('created_at', since)] })
  const handoffs = useList('handoff_events', { filters: [f.gte('created_at', since)] })
  const conversations = useList('conversations')
  const contacts = useList('contacts', { filters: [f.in('lead_status', ['qualified', 'customer'])] })
  const loading = agents.isLoading || aiMessages.isLoading || logs.isLoading || handoffs.isLoading || conversations.isLoading || contacts.isLoading
  const error = agents.error ?? aiMessages.error ?? logs.error ?? handoffs.error ?? conversations.error ?? contacts.error

  const data = useMemo(() => {
    const convContact = new Map((conversations.data ?? []).map((x) => [x.id, x.contact_id]))
    const qualifiedContacts = new Set((contacts.data ?? []).map((x) => x.id))
    const stats = (r: typeof range, agentId?: string) => {
      const msgs = within(aiMessages.data ?? [], r, (m) => m.created_at).filter((m) => !agentId || m.sender_id === agentId)
      const convIds = new Set(msgs.map((m) => m.conversation_id))
      const ho = within(handoffs.data ?? [], r, (h) => h.created_at).filter((h) => !agentId || h.agent_id === agentId)
      const hoConvs = new Set(ho.map((h) => h.conversation_id))
      for (const id of hoConvs) convIds.add(id)
      const lg = within(logs.data ?? [], r, (l) => l.created_at).filter((l) => !agentId || l.agent_id === agentId)
      const qualified = new Set([...convIds].map((id) => convContact.get(id)).filter((cid): cid is string => !!cid && qualifiedContacts.has(cid)))
      return {
        msgs, ho, lg,
        conversations: convIds.size,
        handoffs: hoConvs.size,
        handoffRate: ratio(hoConvs.size, convIds.size),
        resolution: convIds.size ? 1 - ratio(hoConvs.size, convIds.size) : 0,
        confidence: avg(lg.map((l) => l.confidence)),
        helpful: lg.filter((l) => l.rating === 'up').length,
        rated: lg.filter((l) => l.rating).length,
        qualified: qualified.size,
      }
    }
    const cur = stats(range)
    const before = stats(prev)

    const kpis: KpiDef[] = [
      { label: 'AI conversations', current: cur.conversations, previous: before.conversations, format: fmt.number, icon: Bot },
      { label: 'Resolved by AI', current: cur.resolution, previous: before.resolution, format: pct, icon: Sparkles, empty: !cur.conversations },
      { label: 'Handoff rate', current: cur.handoffRate, previous: before.handoffRate, format: pct, icon: Handshake, invert: true, empty: !cur.conversations },
      { label: 'Qualified leads', current: cur.qualified, previous: before.qualified, format: fmt.number, icon: UserCheck },
      { label: 'Avg confidence', current: cur.confidence, previous: before.confidence, format: pct, icon: Gauge, empty: !cur.lg.length },
    ]

    // Distinct conversations the AI replied in, per day
    const convDay = new Map<string, Set<string>>()
    for (const m of cur.msgs) {
      const d = m.created_at.slice(0, 10)
      if (!convDay.has(d)) convDay.set(d, new Set())
      convDay.get(d)!.add(m.conversation_id)
    }
    const daily = trendRows(range, {
      conversations: new Map(daysIn(range).map((d) => [d, convDay.get(d)?.size ?? 0])),
      handoffs: perDay(cur.ho, range, (h) => h.created_at),
    })

    const reasons = new Map<string, number>()
    for (const h of cur.ho) reasons.set(h.rule, (reasons.get(h.rule) ?? 0) + 1)
    const reasonRows = [...reasons.entries()].sort((a, b) => b[1] - a[1]).map(([rule, n]) => ({ label: RULE_LABEL[rule] ?? humanise(rule), value: n, color: c.series[0] }))

    const confidence = BUCKETS.map((b) => ({ label: b.label, value: cur.lg.filter((l) => l.confidence >= b.min && l.confidence < b.max).length, color: c.series[0] }))
    const ratings = [
      { label: 'Helpful', value: cur.helpful, color: c.series[0] },
      { label: 'Not helpful', value: cur.lg.filter((l) => l.rating === 'down').length, color: c.series[0] },
      { label: 'Not rated', value: cur.lg.length - cur.rated, color: c.series[0] },
    ]

    const agentRows: AgentRow[] = (agents.data ?? []).map((a) => {
      const s = stats(range, a.id)
      return { agent: a, conversations: s.conversations, handoffs: s.handoffs, handoffRate: s.handoffRate, confidence: s.confidence, helpful: s.helpful, rated: s.rated, qualified: s.qualified }
    }).sort((a, b) => b.conversations - a.conversations)

    return { kpis, daily, reasonRows, confidence, ratings, agentRows, hasConv: cur.conversations > 0, hasLogs: cur.lg.length > 0 }
  }, [agents.data, aiMessages.data, logs.data, handoffs.data, conversations.data, contacts.data, range, prev, c])

  const report = useMemo(() => (loading ? null : { tab: 'AI agents', kpis: kpiReport(data.kpis), tables: [tableReport('AI agents', COLUMNS, data.agentRows)] }), [loading, data])
  useRegisterReport(report)

  if (error) return <ErrorState error={error} onRetry={() => { agents.refetch(); aiMessages.refetch(); logs.refetch(); handoffs.refetch() }} />

  return (
    <div className="space-y-6">
      <KpiRow items={data.kpis} loading={loading} />
      <ChartGrid>
        <ChartBox
          title="AI conversations and handoffs"
          description="Conversations the AI replied in vs those handed to a person, per day"
          loading={loading}
          empty={!data.hasConv}
          legend={<ChartLegend items={[{ label: 'AI conversations', color: c.series[2] }, { label: 'Handoffs', color: c.series[1] }]} />}
        >
          <TrendChart data={data.daily} series={[{ key: 'conversations', name: 'AI conversations', color: c.series[2] }, { key: 'handoffs', name: 'Handoffs', color: c.series[1] }]} format={fmt.number} />
        </ChartBox>
        <ChartBox title="Why conversations were handed off" description="Handoff events by trigger" loading={loading} empty={!data.reasonRows.length} height={Math.max(160, data.reasonRows.length * 38 + 30)}>
          <CategoryBars layout="horizontal" name="Handoffs" format={fmt.number} data={data.reasonRows} />
        </ChartBox>
        <ChartBox title="Answer confidence" description="How sure the AI was of each answer" loading={loading} empty={!data.hasLogs}>
          <CategoryBars name="Answers" format={fmt.number} data={data.confidence} />
        </ChartBox>
        <ChartBox title="Answer ratings" description="Thumbs up / down given by your team when reviewing answers" loading={loading} empty={!data.hasLogs}>
          <CategoryBars name="Answers" format={fmt.number} data={data.ratings} />
        </ChartBox>
      </ChartGrid>
      <DataTable
        title="AI agent performance"
        description="Activity in this period. CSAT is the agent’s lifetime score."
        columns={COLUMNS}
        rows={data.agentRows}
        rowKey={(r) => r.agent.id}
        loading={loading}
        emptyIcon={Bot}
        emptyTitle="No AI agents yet"
        emptyDescription="Create an AI agent to answer messages around the clock."
        emptyAction={<Button size="sm" onClick={() => navigate('/ai-agents')}>Create an AI agent</Button>}
      />
    </div>
  )
}
