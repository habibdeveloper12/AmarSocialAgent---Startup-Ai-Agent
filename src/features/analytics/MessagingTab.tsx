// /analytics/messaging — message volume, response time and resolution across every inbox channel.

import { CheckCircle2, Inbox, MessageSquare, Send, Timer } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ChannelType } from '@shared/channels.ts'
import { f } from '@shared/db.ts'
import type { Conversation, Message } from '@shared/types.ts'
import { ChartLegend, useChartColors } from '@/components/charts'
import { ChannelChip } from '@/components/channel'
import { ErrorState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { useList } from '@/data/hooks'
import { fmt } from '@/lib/utils'
import { CategoryBars, TrendChart } from '../ads/ui'
import { ChartBox, ChartGrid, DataTable, GhostLegend, KpiRow, kpiReport, tableReport, type Column, type KpiDef } from './components'
import { useAnalytics, useRegisterReport } from './context'
import { avg, avgPerDay, channelLabels, minutesFmt, pct, perDay, ratio, responseSamples, round, startIso, trendRows, within, type DateRange } from './lib'

interface ChannelRow {
  id: string
  name: string
  short: string
  type: ChannelType
  conversations: number
  inbound: number
  replies: number
  response: number
  resolution: number
}

const COLUMNS: Column<ChannelRow>[] = [
  { header: 'Channel', cell: (r) => <span className="inline-flex items-center gap-2 whitespace-nowrap"><ChannelChip type={r.type} label={r.name} /></span>, csv: (r) => r.name },
  { header: 'Conversations', align: 'right', cell: (r) => fmt.number(r.conversations), csv: (r) => r.conversations },
  { header: 'Inbound', align: 'right', cell: (r) => fmt.number(r.inbound), csv: (r) => r.inbound },
  { header: 'Replies', align: 'right', cell: (r) => fmt.number(r.replies), csv: (r) => r.replies },
  { header: 'Avg response', align: 'right', cell: (r) => minutesFmt(r.response), csv: (r) => round(r.response, 1) },
  { header: 'Resolved', align: 'right', cell: (r) => pct(r.resolution), csv: (r) => (r.resolution * 100).toFixed(1) + '%' },
]

const isReply = (m: Message) => m.direction === 'outbound' && m.kind !== 'note' && (m.sender_type === 'ai' || m.sender_type === 'human')
const isInbound = (m: Message) => m.direction === 'inbound' && m.kind !== 'note'
const minFmt = (v: number) => `${fmt.number(v)}m`

function periodStats(messages: Message[], convs: Map<string, Conversation>, r: DateRange, samples: ReturnType<typeof responseSamples>) {
  const msgs = within(messages, r, (m) => m.created_at)
  const active = new Set(msgs.map((m) => m.conversation_id))
  const closed = [...active].filter((id) => convs.get(id)?.status === 'closed').length
  return {
    msgs,
    inbound: msgs.filter(isInbound).length,
    replies: msgs.filter(isReply).length,
    conversations: active.size,
    response: avg(within(samples, r, (s) => s.askedAt).map((s) => s.minutes)),
    resolution: ratio(closed, active.size),
  }
}

export function MessagingTab() {
  const { range, prev, fetchFrom, compare } = useAnalytics()
  const navigate = useNavigate()
  const c = useChartColors()
  const conversations = useList('conversations')
  const messages = useList('messages', { filters: [f.gte('created_at', startIso(fetchFrom))] })
  const channels = useList('channels')
  const loading = conversations.isLoading || messages.isLoading || channels.isLoading
  const error = conversations.error ?? messages.error ?? channels.error

  const data = useMemo(() => {
    const msgs = messages.data ?? []
    const convs = new Map((conversations.data ?? []).map((x) => [x.id, x]))
    const samples = responseSamples(msgs)
    const cur = periodStats(msgs, convs, range, samples)
    const before = periodStats(msgs, convs, prev, samples)

    const kpis: KpiDef[] = [
      { label: 'Inbound messages', current: cur.inbound, previous: before.inbound, format: fmt.number, icon: Inbox },
      { label: 'Replies sent', current: cur.replies, previous: before.replies, format: fmt.number, icon: Send },
      { label: 'Conversations', current: cur.conversations, previous: before.conversations, format: fmt.number, icon: MessageSquare },
      { label: 'Avg response time', current: cur.response, previous: before.response, format: minutesFmt, icon: Timer, invert: true },
      { label: 'Resolution rate', current: cur.resolution, previous: before.resolution, format: pct, icon: CheckCircle2, empty: !cur.conversations },
    ]

    const volume = trendRows(range, {
      inbound: perDay(cur.msgs.filter(isInbound), range, (m) => m.created_at),
      replies: perDay(cur.msgs.filter(isReply), range, (m) => m.created_at),
    })
    const curSamples = within(samples, range, (s) => s.askedAt)
    const response = trendRows(
      range,
      { response: avgPerDay(curSamples, range, (s) => s.askedAt, (s) => s.minutes) },
      compare ? avgPerDay(within(samples, prev, (s) => s.askedAt), prev, (s) => s.askedAt, (s) => s.minutes) : undefined,
      1,
    )
    const replies = cur.msgs.filter(isReply)
    const responders = trendRows(range, {
      ai: perDay(replies.filter((m) => m.sender_type === 'ai'), range, (m) => m.created_at),
      human: perDay(replies.filter((m) => m.sender_type === 'human'), range, (m) => m.created_at),
    })

    const labels = channelLabels(channels.data ?? [])
    const channelRows: ChannelRow[] = (channels.data ?? []).map((ch) => {
      const own = cur.msgs.filter((m) => convs.get(m.conversation_id)?.channel_id === ch.id)
      const active = new Set(own.map((m) => m.conversation_id))
      const ownSamples = curSamples.filter((s) => convs.get(s.conversationId)?.channel_id === ch.id)
      return {
        id: ch.id, name: ch.name, short: labels.get(ch.id) ?? ch.name, type: ch.type,
        conversations: active.size,
        inbound: own.filter(isInbound).length,
        replies: own.filter(isReply).length,
        response: avg(ownSamples.map((s) => s.minutes)),
        resolution: ratio([...active].filter((id) => convs.get(id)?.status === 'closed').length, active.size),
      }
    }).filter((r) => r.conversations > 0).sort((a, b) => b.inbound + b.replies - (a.inbound + a.replies))

    return { kpis, volume, response, responders, channelRows, hasData: cur.msgs.length > 0, hasSamples: curSamples.length > 0 }
  }, [messages.data, conversations.data, channels.data, range, prev, compare])

  const report = useMemo(() => (loading ? null : { tab: 'Messaging', kpis: kpiReport(data.kpis), tables: [tableReport('Channels', COLUMNS, data.channelRows)] }), [loading, data])
  useRegisterReport(report)

  if (error) return <ErrorState error={error} onRetry={() => { conversations.refetch(); messages.refetch() }} />

  const barH = Math.max(160, data.channelRows.length * 34 + 30)
  return (
    <div className="space-y-6">
      <KpiRow items={data.kpis} loading={loading} />
      <ChartGrid>
        <ChartBox
          title="Message volume"
          description="Messages received and replies sent per day"
          loading={loading}
          empty={!data.hasData}
          legend={<ChartLegend items={[{ label: 'Inbound', color: c.series[0] }, { label: 'Replies', color: c.series[1] }]} />}
        >
          <TrendChart data={data.volume} series={[{ key: 'inbound', name: 'Inbound', color: c.series[0] }, { key: 'replies', name: 'Replies', color: c.series[1] }]} format={fmt.number} />
        </ChartBox>
        <ChartBox title="Average response time" description="Minutes from a customer’s message to the first reply" loading={loading} empty={!data.hasSamples} legend={<GhostLegend label="Response time" />}>
          <TrendChart data={data.response} series={[{ key: 'response', name: 'Response time', color: c.series[0] }]} ghost={compare} format={minFmt} />
        </ChartBox>
        <ChartBox
          title="Who replied"
          description="Replies per day by AI agents and your team"
          loading={loading}
          empty={!data.hasData}
          legend={<ChartLegend items={[{ label: 'AI agent', color: c.series[2] }, { label: 'Team', color: c.series[3] }]} />}
        >
          <TrendChart kind="bar" stacked data={data.responders} series={[{ key: 'ai', name: 'AI agent', color: c.series[2] }, { key: 'human', name: 'Team', color: c.series[3] }]} format={fmt.number} />
        </ChartBox>
        <ChartBox title="Messages by channel" description="Inbound plus replies for the period" loading={loading} empty={!data.channelRows.length} height={barH}>
          <CategoryBars layout="horizontal" name="Messages" format={fmt.number} data={data.channelRows.map((r) => ({ label: r.short, value: r.inbound + r.replies, color: c.series[0] }))} />
        </ChartBox>
      </ChartGrid>
      <DataTable
        title="Channel performance"
        description="Conversations with activity in this period"
        columns={COLUMNS}
        rows={data.channelRows}
        rowKey={(r) => r.id}
        loading={loading}
        emptyIcon={MessageSquare}
        emptyTitle="No conversations in this period"
        emptyDescription="Connect a channel or try a longer date range."
        emptyAction={<Button size="sm" onClick={() => navigate('/channels')}>Connect a channel</Button>}
      />
    </div>
  )
}
