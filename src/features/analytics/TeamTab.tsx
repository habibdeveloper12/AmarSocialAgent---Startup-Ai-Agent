// /analytics/team — per-teammate replies, response time, closed conversations and calls.

import { CheckCircle2, MessagesSquare, Send, Timer, Users } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { f } from '@shared/db.ts'
import type { Role } from '@shared/types.ts'
import { ChartLegend, useChartColors } from '@/components/charts'
import { ErrorState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/form-controls'
import { Badge } from '@/components/ui/primitives'
import { useWorkspace } from '@/app/session'
import { useList } from '@/data/hooks'
import { fmt } from '@/lib/utils'
import { CategoryBars, TrendChart } from '../ads/ui'
import { ChartBox, ChartGrid, DataTable, KpiRow, kpiReport, tableReport, type Column, type KpiDef } from './components'
import { useAnalytics, useRegisterReport } from './context'
import { avg, humanise, minutesFmt, perDay, pickupSamples, round, startIso, trendRows, within } from './lib'

interface MemberRow {
  id: string
  name: string
  email: string
  role: Role
  replies: number
  conversations: number
  response: number
  closed: number
  notes: number
  calls: number
  lastActive: string | null
}

const COLUMNS: Column<MemberRow>[] = [
  {
    header: 'Teammate',
    cell: (r) => (
      <span className="flex items-center gap-2.5">
        <Avatar name={r.name} size={28} />
        <span className="min-w-0">
          <span className="block whitespace-nowrap font-medium">{r.name}</span>
          <span className="block text-xs text-muted-foreground">{r.email}</span>
        </span>
      </span>
    ),
    csv: (r) => r.name,
  },
  { header: 'Role', cell: (r) => <Badge variant="outline">{humanise(r.role)}</Badge>, csv: (r) => r.role },
  { header: 'Replies', align: 'right', cell: (r) => fmt.number(r.replies), csv: (r) => r.replies },
  { header: 'Conversations', align: 'right', cell: (r) => fmt.number(r.conversations), csv: (r) => r.conversations },
  { header: 'Avg pickup', align: 'right', cell: (r) => minutesFmt(r.response), csv: (r) => round(r.response, 1) },
  { header: 'Closed', align: 'right', cell: (r) => fmt.number(r.closed), csv: (r) => r.closed },
  { header: 'Notes', align: 'right', cell: (r) => fmt.number(r.notes), csv: (r) => r.notes },
  { header: 'Calls', align: 'right', cell: (r) => fmt.number(r.calls), csv: (r) => r.calls },
  { header: 'Last active', align: 'right', cell: (r) => <span className="whitespace-nowrap">{fmt.relative(r.lastActive)}</span>, csv: (r) => r.lastActive ?? '' },
]

const minFmt = (v: number) => `${fmt.number(v)}m`

export function TeamTab() {
  const { range, prev, fetchFrom } = useAnalytics()
  const { members } = useWorkspace()
  const navigate = useNavigate()
  const c = useChartColors()
  const since = startIso(fetchFrom)
  const messages = useList('messages', { filters: [f.gte('created_at', since)] })
  const conversations = useList('conversations')
  const calls = useList('calls', { filters: [f.gte('started_at', since)] })
  const loading = messages.isLoading || conversations.isLoading || calls.isLoading
  const error = messages.error ?? conversations.error ?? calls.error

  const data = useMemo(() => {
    const msgs = messages.data ?? []
    const samples = pickupSamples(msgs)
    const stats = (r: typeof range) => {
      const m = within(msgs, r, (x) => x.created_at).filter((x) => x.sender_type === 'human' || x.sender_type === 'ai')
      const replies = m.filter((x) => x.sender_type === 'human' && x.kind !== 'note')
      const closed = within(conversations.data ?? [], r, (x) => x.last_message_at).filter((x) => x.status === 'closed' && x.handled_by === 'human')
      return {
        m, replies, closed,
        notes: m.filter((x) => x.kind === 'note'),
        samples: within(samples, r, (s) => s.askedAt),
        conversations: new Set(replies.map((x) => x.conversation_id)).size,
        active: new Set(replies.map((x) => x.sender_id)).size,
      }
    }
    const cur = stats(range)
    const before = stats(prev)
    const kpis: KpiDef[] = [
      { label: 'Team replies', current: cur.replies.length, previous: before.replies.length, format: fmt.number, icon: Send },
      { label: 'Conversations', current: cur.conversations, previous: before.conversations, format: fmt.number, icon: MessagesSquare },
      { label: 'Avg pickup time', current: avg(cur.samples.map((s) => s.minutes)), previous: avg(before.samples.map((s) => s.minutes)), format: minutesFmt, icon: Timer, invert: true },
      { label: 'Closed by team', current: cur.closed.length, previous: before.closed.length, format: fmt.number, icon: CheckCircle2 },
      { label: 'Active teammates', current: cur.active, previous: before.active, format: fmt.number, icon: Users },
    ]

    const curCalls = within(calls.data ?? [], range, (x) => x.started_at)
    const rows: MemberRow[] = members
      .filter((mem) => mem.status === 'active')
      .map((mem) => {
        const mine = cur.replies.filter((x) => x.sender_id === mem.user_id)
        return {
          id: mem.user_id,
          name: mem.profile?.full_name ?? 'Teammate',
          email: mem.profile?.email ?? '',
          role: mem.role,
          replies: mine.length,
          conversations: new Set(mine.map((x) => x.conversation_id)).size,
          response: avg(cur.samples.filter((s) => s.responderId === mem.user_id).map((s) => s.minutes)),
          closed: cur.closed.filter((x) => x.assignee_id === mem.user_id).length,
          notes: cur.notes.filter((x) => x.sender_id === mem.user_id).length,
          calls: curCalls.filter((x) => x.agent_user_id === mem.user_id).length,
          lastActive: mem.last_active_at,
        }
      })
      .sort((a, b) => b.replies - a.replies || a.name.localeCompare(b.name))

    const split = trendRows(range, {
      ai: perDay(cur.m.filter((x) => x.sender_type === 'ai' && x.kind !== 'note'), range, (x) => x.created_at),
      human: perDay(cur.replies, range, (x) => x.created_at),
    })
    const withReplies = rows.filter((r) => r.replies > 0)
    return {
      kpis, rows, split,
      repliesBars: withReplies.map((r) => ({ label: r.name, value: r.replies, color: c.series[0] })),
      responseBars: withReplies.filter((r) => r.response > 0).sort((a, b) => a.response - b.response).map((r) => ({ label: r.name, value: round(r.response, 1), color: c.series[0] })),
      closedBars: rows.filter((r) => r.closed > 0).sort((a, b) => b.closed - a.closed).map((r) => ({ label: r.name, value: r.closed, color: c.series[0] })),
      hasData: cur.m.length > 0,
    }
  }, [messages.data, conversations.data, calls.data, members, range, prev, c])

  const report = useMemo(() => (loading ? null : { tab: 'Team', kpis: kpiReport(data.kpis), tables: [tableReport('Team performance', COLUMNS, data.rows)] }), [loading, data])
  useRegisterReport(report)

  if (error) return <ErrorState error={error} onRetry={() => { messages.refetch(); conversations.refetch(); calls.refetch() }} />

  const h = (n: number) => Math.max(160, n * 34 + 30)
  return (
    <div className="space-y-6">
      <KpiRow items={data.kpis} loading={loading} />
      <ChartGrid>
        <ChartBox
          title="Team and AI replies"
          description="Replies per day — how the workload is shared"
          loading={loading}
          empty={!data.hasData}
          legend={<ChartLegend items={[{ label: 'AI agent', color: c.series[2] }, { label: 'Team', color: c.series[3] }]} />}
        >
          <TrendChart data={data.split} series={[{ key: 'ai', name: 'AI agent', color: c.series[2] }, { key: 'human', name: 'Team', color: c.series[3] }]} format={fmt.number} />
        </ChartBox>
        <ChartBox title="Replies by teammate" description="Messages sent to customers (excludes internal notes)" loading={loading} empty={!data.repliesBars.length} height={h(data.repliesBars.length)}>
          <CategoryBars layout="horizontal" name="Replies" format={fmt.number} data={data.repliesBars} />
        </ChartBox>
        <ChartBox title="Average pickup time by teammate" description="Minutes from the customer’s last message to the teammate’s first reply — shorter is faster" loading={loading} empty={!data.responseBars.length} height={h(data.responseBars.length)}>
          <CategoryBars layout="horizontal" name="Pickup time" format={minFmt} data={data.responseBars} />
        </ChartBox>
        <ChartBox title="Conversations closed by teammate" description="Assigned conversations closed in this period" loading={loading} empty={!data.closedBars.length} height={h(data.closedBars.length)}>
          <CategoryBars layout="horizontal" name="Closed" format={fmt.number} data={data.closedBars} />
        </ChartBox>
      </ChartGrid>
      <DataTable
        title="Team performance"
        description="Active members of this workspace"
        columns={COLUMNS}
        rows={data.rows}
        rowKey={(r) => r.id}
        loading={loading}
        emptyIcon={Users}
        emptyTitle="No teammates yet"
        emptyDescription="Invite your team to share the inbox and track their performance here."
        emptyAction={<Button size="sm" onClick={() => navigate('/settings')}>Invite teammates</Button>}
      />
    </div>
  )
}
