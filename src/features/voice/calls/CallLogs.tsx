import { Download, PhoneCall, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Call, CallOutcome } from '@shared/types.ts'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Segmented, Select } from '@/components/ui/form-controls'
import { Card, Input } from '@/components/ui/primitives'
import { useList } from '@/data/hooks'
import { downloadFile, fmt } from '@/lib/utils'
import { useContacts } from '../hooks'
import { OUTCOMES, SENTIMENT, USE_CASE_LABEL } from '../lib'
import { SimulateCallButton } from '../parts'
import { VoiceShell } from '../VoiceShell'
import { CallDetailSheet } from './CallDetailSheet'
import { CallTable } from './CallTable'

const PAGE = 25
type Dir = 'all' | 'inbound' | 'outbound'

export function CallLogs() {
  const { callId } = useParams()
  const navigate = useNavigate()
  const calls = useList('calls', { order: [{ column: 'started_at', ascending: false }] })
  const agents = useList('voice_agents')
  const contacts = useContacts()
  const [q, setQ] = useState('')
  const [dir, setDir] = useState<Dir>('all')
  const [outcome, setOutcome] = useState('all')
  const [sentiment, setSentiment] = useState('all')
  const [handled, setHandled] = useState('all')
  const [agent, setAgent] = useState('all')
  const [shown, setShown] = useState(PAGE)

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (calls.data ?? []).filter((c) => {
      if (dir !== 'all' && c.direction !== dir) return false
      if (outcome !== 'all' && c.outcome !== outcome) return false
      if (sentiment !== 'all' && c.sentiment !== sentiment) return false
      if (handled !== 'all' && c.handled_by !== handled) return false
      if (agent !== 'all' && c.voice_agent_id !== agent) return false
      if (term) {
        const hay = `${contacts.nameOf(c.contact_id)} ${c.from_number} ${c.to_number} ${c.summary ?? ''}`.toLowerCase()
        if (!hay.includes(term)) return false
      }
      return true
    })
  }, [calls.data, q, dir, outcome, sentiment, handled, agent, contacts])

  const active = q || dir !== 'all' || outcome !== 'all' || sentiment !== 'all' || handled !== 'all' || agent !== 'all'
  const reset = () => { setQ(''); setDir('all'); setOutcome('all'); setSentiment('all'); setHandled('all'); setAgent('all') }

  const exportCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const rows = filtered.map((c: Call) => [fmt.dateTime(c.started_at), contacts.nameOf(c.contact_id), c.direction, USE_CASE_LABEL[c.use_case], c.status, c.outcome ? OUTCOMES[c.outcome].label : '', c.sentiment ?? '', c.duration_sec, c.cost.toFixed(2), c.summary ?? ''].map(esc).join(','))
    downloadFile(`calls-${new Date().toISOString().slice(0, 10)}.csv`, ['Started,Contact,Direction,Type,Status,Outcome,Sentiment,Duration (s),Cost (AUD),Summary', ...rows].join('\n'))
  }

  return (
    <VoiceShell
      title="Call logs"
      description="Every call with its recording, transcript, AI summary, sentiment and outcome."
      actions={<><Button variant="outline" onClick={exportCsv} disabled={!filtered.length}><Download />Export CSV</Button><SimulateCallButton variant="gradient" /></>}
    >
      <Card className="mb-4 p-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE) }} placeholder="Search name, number or summary" className="pl-9" aria-label="Search calls" />
          </div>
          <Segmented size="sm" value={dir} onChange={(v) => { setDir(v); setShown(PAGE) }} options={[{ value: 'all', label: 'All' }, { value: 'inbound', label: 'Inbound' }, { value: 'outbound', label: 'Outbound' }]} />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:w-[560px]">
            <Select aria-label="Outcome" value={outcome} onValueChange={setOutcome} options={[{ value: 'all', label: 'Any outcome' }, ...(Object.keys(OUTCOMES) as CallOutcome[]).map((k) => ({ value: k, label: OUTCOMES[k].label }))]} />
            <Select aria-label="Sentiment" value={sentiment} onValueChange={setSentiment} options={[{ value: 'all', label: 'Any sentiment' }, ...Object.entries(SENTIMENT).map(([k, v]) => ({ value: k, label: v.label }))]} />
            <Select aria-label="Handled by" value={handled} onValueChange={setHandled} options={[{ value: 'all', label: 'AI or team' }, { value: 'ai', label: 'AI agent' }, { value: 'human', label: 'Team member' }]} />
            <Select aria-label="Voice agent" value={agent} onValueChange={setAgent} options={[{ value: 'all', label: 'All agents' }, ...(agents.data ?? []).map((a) => ({ value: a.id, label: a.name }))]} />
          </div>
        </div>
        {active && (
          <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
            <span>{fmt.number(filtered.length)} of {fmt.number(calls.data?.length ?? 0)} calls</span>
            <Button variant="ghost" size="sm" onClick={reset}><X />Clear filters</Button>
          </div>
        )}
      </Card>

      {calls.isLoading || contacts.isLoading ? (
        <Card className="p-5"><ListSkeleton rows={8} /></Card>
      ) : calls.error ? (
        <ErrorState error={calls.error} onRetry={() => calls.refetch()} />
      ) : !calls.data?.length ? (
        <Card><EmptyState icon={PhoneCall} title="No calls yet" description="When your voice agents answer or place calls, you’ll find recordings, transcripts and summaries here." action={<SimulateCallButton variant="gradient" />} /></Card>
      ) : !filtered.length ? (
        <Card><EmptyState icon={Search} title="No calls match these filters" description="Try a different search or clear the filters." action={<Button variant="outline" onClick={reset}>Clear filters</Button>} /></Card>
      ) : (
        <>
          <CallTable calls={filtered.slice(0, shown)} contacts={contacts} onSelect={(id) => navigate(id ? `/voice/calls/${id}` : '/voice/calls')} />
          {filtered.length > shown && (
            <div className="mt-4 flex justify-center"><Button variant="outline" onClick={() => setShown((s) => s + PAGE)}>Show more ({fmt.number(filtered.length - shown)} left)</Button></div>
          )}
        </>
      )}
      <CallDetailSheet callId={callId ?? null} onClose={() => navigate('/voice/calls')} />
    </VoiceShell>
  )
}
