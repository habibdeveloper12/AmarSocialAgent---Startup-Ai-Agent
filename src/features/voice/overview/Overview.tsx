import { CalendarCheck, Clock, DollarSign, Phone, PhoneCall, Radio, Sparkles } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { EmptyState, KpiCard, ListSkeleton, StatusBadge } from '@/components/common'
import { axisProps, ChartCard, ChartLegend, ChartTooltip, useChartColors } from '@/components/charts'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, Skeleton } from '@/components/ui/primitives'
import { useList } from '@/data/hooks'
import { fmt, sum } from '@/lib/utils'
import { useContacts } from '../hooks'
import { OUTCOMES, USE_CASE_LABEL } from '../lib'
import { OutcomeBadge, SimulateCallButton, VoiceAvatar } from '../parts'
import { VoiceShell } from '../VoiceShell'
import { CallsByOutcome } from './CallsByOutcome'

const DAYS = 14

export function Overview() {
  const calls = useList('calls', { order: [{ column: 'started_at', ascending: false }] })
  const agents = useList('voice_agents', { order: [{ column: 'created_at', ascending: true }] })
  const contacts = useContacts()
  const c = useChartColors()
  const list = calls.data ?? []
  const since = Date.now() - DAYS * 864e5
  const recent = list.filter((x) => new Date(x.started_at).getTime() >= since)
  const answered = recent.filter((x) => x.status === 'completed' || x.status === 'voicemail')
  const byAi = answered.filter((x) => x.handled_by === 'ai')
  const booked = recent.filter((x) => x.outcome === 'booked')
  const talk = answered.filter((x) => x.duration_sec > 0)

  const series = [
    { key: 'ai', name: 'Handled by AI', color: c.series[0] },
    { key: 'human', name: 'Handled by team', color: c.series[1] },
    { key: 'missed', name: 'Missed', color: c.series[2] },
  ]
  const daily = useMemo(() => {
    const rows = Array.from({ length: DAYS }, (_, i) => {
      const d = new Date()
      d.setHours(0, 0, 0, 0)
      d.setDate(d.getDate() - (DAYS - 1 - i))
      return { day: d.toISOString().slice(0, 10), label: fmt.date(d.toISOString(), 'd MMM'), ai: 0, human: 0, missed: 0 }
    })
    for (const x of calls.data ?? []) {
      const d = new Date(x.started_at)
      d.setHours(0, 0, 0, 0)
      const row = rows.find((r) => r.day === d.toISOString().slice(0, 10))
      if (!row) continue
      if (x.status === 'missed' || x.status === 'failed') row.missed++
      else if (x.handled_by === 'human') row.human++
      else row.ai++
    }
    return rows
  }, [calls.data])

  return (
    <VoiceShell
      title="AI Voice Agents"
      description="AI receptionists that answer calls, call back missed callers, ring new leads in seconds and run outbound campaigns — with every call recorded, transcribed and summarised."
      actions={<SimulateCallButton variant="gradient" />}
    >
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <KpiCard label="Calls (14 days)" icon={Phone} loading={calls.isLoading} value={fmt.number(recent.length)} hint={`${fmt.number(answered.length)} answered`} />
        <KpiCard label="Handled by AI" icon={Sparkles} loading={calls.isLoading} value={answered.length ? fmt.percent(byAi.length / answered.length, 0) : '—'} hint="Of answered calls" />
        <KpiCard label="Appointments booked" icon={CalendarCheck} loading={calls.isLoading} value={fmt.number(booked.length)} hint={recent.length ? `${fmt.percent(booked.length / recent.length, 0)} of calls` : 'No calls yet'} />
        <KpiCard label="Avg. call length" icon={Clock} loading={calls.isLoading} value={talk.length ? fmt.duration(Math.round(sum(talk, (x) => x.duration_sec) / talk.length)) : '—'} hint="Connected calls" />
        <KpiCard label="Voice spend" icon={DollarSign} loading={calls.isLoading} value={fmt.currency(sum(recent, (x) => x.cost))} hint="Call minutes, AUD" />
      </div>

      <div className="mb-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px] [&>*]:min-w-0">
        <ChartCard
          title="Calls per day"
          description="Who handled each call over the last 14 days"
          legend={<ChartLegend items={series.map((s) => ({ label: s.name, color: s.color }))} />}
          height={280}
        >
          {calls.isLoading ? (
            <Skeleton className="h-full w-full" />
          ) : !recent.length ? (
            <EmptyState compact icon={PhoneCall} title="No calls in the last 14 days" description="Simulate a call to see how the AI agent handles it." action={<SimulateCallButton size="sm" />} />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={daily} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="22%">
                <CartesianGrid stroke={c.grid} vertical={false} />
                <XAxis dataKey="label" {...axisProps(c)} minTickGap={16} />
                <YAxis {...axisProps(c)} width={32} allowDecimals={false} />
                <Tooltip cursor={{ fill: c.grid, opacity: 0.4 }} content={<ChartTooltip />} />
                {series.map((s, i) => (
                  <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} stackId="a" radius={i === series.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]} maxBarSize={32} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
        <CallsByOutcome calls={recent} loading={calls.isLoading} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px] [&>*]:min-w-0">
        <Card>
          <CardHeader>
            <CardTitle>Recent calls</CardTitle>
            <Button variant="ghost" size="sm" asChild><Link to="/voice/calls">View all</Link></Button>
          </CardHeader>
          <div className="px-5 pb-5">
            {calls.isLoading ? (
              <ListSkeleton rows={5} />
            ) : !list.length ? (
              <EmptyState compact icon={PhoneCall} title="No calls yet" description="Once your AI agent starts answering, every call shows up here." action={<SimulateCallButton size="sm" />} />
            ) : (
              <ul className="divide-y divide-border/70">
                {list.slice(0, 6).map((x) => (
                  <li key={x.id}>
                    <Link to={`/voice/calls/${x.id}`} className="flex items-center gap-3 rounded-lg py-2.5 transition hover:bg-muted/50">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted"><Phone className="size-4" aria-hidden /></span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{contacts.nameOf(x.contact_id)}</div>
                        <div className="truncate text-xs text-muted-foreground">{USE_CASE_LABEL[x.use_case]} · {fmt.duration(x.duration_sec)} · {fmt.relative(x.started_at)}</div>
                      </div>
                      <OutcomeBadge outcome={x.outcome} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Voice agents</CardTitle>
            <Button variant="ghost" size="sm" asChild><Link to="/voice/agents">Manage</Link></Button>
          </CardHeader>
          <div className="space-y-3 px-5 pb-5">
            {agents.isLoading ? (
              <ListSkeleton rows={2} />
            ) : !agents.data?.length ? (
              <EmptyState compact icon={Radio} title="No voice agents yet" description="Create an AI receptionist to start answering calls." action={<Button size="sm" asChild><Link to="/voice/agents?new=1">Create voice agent</Link></Button>} />
            ) : (
              agents.data.map((a) => {
                const mine = list.filter((x) => x.voice_agent_id === a.id)
                return (
                  <Link key={a.id} to={`/voice/agents/${a.id}`} className="flex items-center gap-3 rounded-xl border border-border/70 p-3 transition hover:bg-muted/40">
                    <VoiceAvatar size={40} active={a.status === 'active'} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{a.name}</div>
                      <div className="text-xs text-muted-foreground">{fmt.number(mine.length)} calls · {fmt.number(mine.filter((x) => x.outcome === 'booked').length)} booked</div>
                    </div>
                    <StatusBadge status={a.status} />
                  </Link>
                )
              })
            )}
            {!!list.length && (
              <p className="pt-1 text-xs text-muted-foreground">
                Top outcome: <span className="font-semibold text-foreground">{topOutcome(list)}</span>
              </p>
            )}
          </div>
        </Card>
      </div>
    </VoiceShell>
  )
}

function topOutcome(list: { outcome: keyof typeof OUTCOMES | null }[]) {
  const counts = new Map<string, number>()
  for (const x of list) if (x.outcome) counts.set(x.outcome, (counts.get(x.outcome) ?? 0) + 1)
  const [top] = [...counts.entries()].sort((a, b) => b[1] - a[1])
  return top ? `${OUTCOMES[top[0] as keyof typeof OUTCOMES].label} (${top[1]})` : '—'
}
