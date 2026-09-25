import { ArrowDownLeft, ArrowUpRight, FileText, MessageSquareText, PhoneCall, PhoneOff, Sparkles, UserRound } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Call } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { EmptyState, SimpleStat } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, Tooltip } from '@/components/ui/overlays'
import { Badge, Skeleton, Textarea } from '@/components/ui/primitives'
import { useInvoke, useRow, useUpdate } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { fmt } from '@/lib/utils'
import { USE_CASE_LABEL } from '../lib'
import { OutcomeBadge, SentimentLabel } from '../parts'
import { RecordingPlayer } from './RecordingPlayer'
import { Transcript } from './Transcript'

export function CallDetailSheet({ callId, onClose }: { callId: string | null; onClose: () => void }) {
  return (
    <Sheet open={!!callId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent title="Call details" description="Recording, transcript and AI summary" width="max-w-xl">
        {callId && <CallDetail key={callId} callId={callId} />}
      </SheetContent>
    </Sheet>
  )
}

function CallDetail({ callId }: { callId: string }) {
  const call = useRow('calls', callId)
  if (call.isLoading) {
    return (
      <div className="space-y-4 p-5">
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-20 w-full" />
        <div className="grid grid-cols-2 gap-3"><Skeleton className="h-14" /><Skeleton className="h-14" /></div>
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }
  if (!call.data) return <EmptyState compact icon={PhoneOff} title="Call not found" description="It may have been deleted." />
  return <CallBody call={call.data} />
}

function CallBody({ call: c }: { call: Call }) {
  const { can } = useWorkspace()
  const contact = useRow('contacts', c.contact_id)
  const agent = useRow('voice_agents', c.voice_agent_id)
  const [pos, setPos] = useState(0)
  const onPosition = useCallback((s: number) => setPos(s), [])
  const [notes, setNotes] = useState(c.notes ?? '')
  const update = useUpdate('calls', { success: 'Notes saved' })
  const sms = useInvoke('voice', { success: 'SMS sent' })
  const canCall = can('voice.call')
  const name = contact.data?.name ?? 'Unknown caller'
  const other = c.direction === 'inbound' ? c.from_number : c.to_number
  const ours = c.direction === 'inbound' ? c.to_number : c.from_number
  const Dir = c.direction === 'inbound' ? ArrowDownLeft : ArrowUpRight
  const smsOk = !!contact.data?.consent_sms
  const followUp = c.outcome === 'booked' ? 'Thanks for your call! Your appointment is confirmed — reply C to confirm or call us to change.' : 'Thanks for speaking with us today. Call us back any time on this number.'

  return (
    <div className="space-y-5 p-5">
      <div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-lg font-semibold">{name}</h3>
            {contact.data?.do_not_call && <Badge variant="danger">Do not call</Badge>}
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Dir className="size-3.5" aria-hidden />
            {c.direction === 'inbound' ? 'Inbound' : 'Outbound'}{c.use_case !== 'inbound' ? ` · ${USE_CASE_LABEL[c.use_case]}` : ''} · <span className="tabular-nums">{other}</span>
          </p>
          <p className="text-xs text-muted-foreground">{fmt.dateTime(c.started_at)} · {c.handled_by === 'ai' ? `AI: ${agent.data?.name ?? 'Voice agent'}` : 'Handled by your team'}</p>
        </div>
      </div>

      {c.transcript.length > 0 && c.duration_sec > 0 ? (
        <RecordingPlayer id={c.id} duration={c.duration_sec} position={pos} onPosition={onPosition} />
      ) : (
        <div className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">No recording — {c.status === 'missed' ? 'the call wasn’t answered.' : 'nothing was recorded.'}</div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SimpleStat label="Outcome" value={<OutcomeBadge outcome={c.outcome} />} />
        <SimpleStat label="Sentiment" value={<SentimentLabel sentiment={c.sentiment} className="text-sm" />} />
        <SimpleStat label="Duration" value={c.duration_sec ? fmt.duration(c.duration_sec) : '—'} />
        <SimpleStat label="Cost" value={fmt.currency(c.cost, 'AUD', 2)} />
      </div>

      <section>
        <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Sparkles className="size-4" aria-hidden />AI summary</h4>
        <p className="rounded-xl bg-muted/60 px-4 py-3 text-sm">{c.summary ?? 'No summary — the call didn’t connect.'}</p>
      </section>

      <section>
        <h4 className="mb-3 flex items-center gap-1.5 text-sm font-semibold"><FileText className="size-4" aria-hidden />Transcript</h4>
        {c.transcript.length ? (
          <Transcript lines={c.transcript} contactName={name} activeT={pos > 0 ? pos : undefined} onSeek={setPos} />
        ) : (
          <p className="text-sm text-muted-foreground">No transcript for this call.</p>
        )}
      </section>

      <section className="space-y-2">
        <h4 className="text-sm font-semibold">Notes</h4>
        <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Add a private note about this call" disabled={!canCall} aria-label="Call notes" />
        <div className="flex justify-end">
          <Tooltip content={canCall ? null : permissionHint('voice.call')}>
            <span><Button size="sm" variant="outline" disabled={!canCall || notes === (c.notes ?? '')} loading={update.isPending} onClick={() => update.mutate({ id: c.id, patch: { notes } })}>Save notes</Button></span>
          </Tooltip>
        </div>
      </section>

      <div className="flex flex-wrap gap-2 border-t border-border/70 pt-4">
        {canCall && !contact.data?.do_not_call ? (
          <Button variant="gradient" size="sm" asChild>
            <Link to={`/voice/softphone?to=${encodeURIComponent(other)}${c.contact_id ? `&contact=${c.contact_id}` : ''}`}><PhoneCall />Call back</Link>
          </Button>
        ) : (
          <Tooltip content={!canCall ? permissionHint('voice.call') : 'This contact is on the do-not-call list'}>
            <span><Button variant="gradient" size="sm" disabled><PhoneCall />Call back</Button></span>
          </Tooltip>
        )}
        <Tooltip content={!canCall ? permissionHint('voice.call') : !smsOk ? 'This contact hasn’t consented to SMS' : followUp}>
          <span>
            <Button variant="outline" size="sm" disabled={!canCall || !smsOk} loading={sms.isPending} onClick={() => sms.mutate({ action: 'send-sms', from: ours, to: other, body: followUp })}>
              <MessageSquareText />Send follow-up SMS
            </Button>
          </span>
        </Tooltip>
        {c.contact_id && <Button variant="ghost" size="sm" asChild><Link to={`/contacts/${c.contact_id}`}><UserRound />View contact</Link></Button>}
      </div>
    </div>
  )
}
