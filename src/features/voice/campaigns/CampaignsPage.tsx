import { CalendarClock, Megaphone, Pause, Pencil, PhoneOutgoing, Play, Plus, Repeat, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { Call, CallCampaign } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { CardGridSkeleton, EmptyState, ErrorState, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/overlays'
import { Card, Progress } from '@/components/ui/primitives'
import { useInvoke, useList, useUpdate } from '@/data/hooks'
import { DEMO_TOOLS } from '@/data/backend'
import { permissionHint } from '@/lib/permissions'
import { fmt } from '@/lib/utils'
import { useContacts } from '../hooks'
import { campaignProgress, DAYS, ineligibleReason, intervalLabel } from '../lib'
import { VoiceShell } from '../VoiceShell'
import { CampaignDialog } from './CampaignDialog'

export function CampaignsPage() {
  const { can } = useWorkspace()
  const campaigns = useList('call_campaigns', { order: [{ column: 'created_at', ascending: false }] })
  const agents = useList('voice_agents')
  const [editing, setEditing] = useState<CallCampaign | null>(null)
  const [open, setOpen] = useState(false)
  const canManage = can('voice.manage')
  const list = campaigns.data ?? []

  const edit = (c: CallCampaign | null) => { setEditing(c); setOpen(true) }
  const newBtn = (
    <Tooltip content={canManage ? null : permissionHint('voice.manage')}>
      <span><Button variant="gradient" disabled={!canManage} onClick={() => edit(null)}><Plus />New campaign</Button></span>
    </Tooltip>
  )

  return (
    <VoiceShell title="Outbound campaigns" description="Let your AI voice agent work through call lists — appointment reminders, reactivation and lead follow-ups — inside compliant call windows." actions={newBtn}>
      {campaigns.isLoading ? (
        <CardGridSkeleton count={2} />
      ) : campaigns.error ? (
        <ErrorState error={campaigns.error} onRetry={() => campaigns.refetch()} />
      ) : !list.length ? (
        <Card><EmptyState icon={Megaphone} title="No campaigns yet" description="Create a call list, pick a call window and let the AI make the calls. Do-not-call contacts are always skipped." action={newBtn} /></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map((c) => <CampaignCard key={c.id} campaign={c} agentName={agents.data?.find((a) => a.id === c.voice_agent_id)?.name ?? 'Voice agent'} canManage={canManage} onEdit={() => edit(c)} />)}
        </div>
      )}
      <CampaignDialog open={open} onOpenChange={setOpen} campaign={editing} />
    </VoiceShell>
  )
}

function CampaignCard({ campaign: c, agentName, canManage, onEdit }: { campaign: CallCampaign; agentName: string; canManage: boolean; onEdit: () => void }) {
  const { can } = useWorkspace()
  const update = useUpdate('call_campaigns')
  const updateCall = useUpdate('calls')
  const sim = useInvoke<Call>('voice', { invalidate: ['calls'] })
  const contacts = useContacts()
  const pct = campaignProgress(c)
  const connectRate = c.stats.called ? c.stats.connected / c.stats.called : 0
  const days = DAYS.filter((d) => c.call_window.days.includes(d.value)).map((d) => d.short).join(', ')
  const setStatus = (status: CallCampaign['status']) => update.mutate({ id: c.id, patch: { status } }, { onSuccess: () => toast.success(status === 'paused' ? 'Campaign paused' : 'Campaign resumed') })
  const hint = canManage ? null : permissionHint('voice.manage')

  // Simulate the dialler placing the next call in the list (skipping anyone now marked do-not-call).
  const dialNext = async () => {
    const next = c.contact_ids.slice(c.stats.called).map((id) => contacts.get(id)).find((x) => x && !ineligibleReason(x, c.dnc_list))
    if (!next) {
      await update.mutateAsync({ id: c.id, patch: { status: 'completed', stats: { ...c.stats, called: c.stats.total } } })
      toast.success('Everyone on the list has been called')
      return
    }
    const call = await sim.mutateAsync({ action: 'simulate-call', voiceAgentId: c.voice_agent_id, useCase: 'outbound' })
    const was = contacts.get(call.contact_id)?.name.split(' ')[0]
    const now = next.name.split(' ')[0]
    await updateCall.mutateAsync({
      id: call.id,
      patch: { campaign_id: c.id, contact_id: next.id, to_number: next.phone ?? call.to_number, transcript: call.transcript.map((l) => ({ ...l, text: was ? l.text.split(was).join(now) : l.text })) },
    })
    const called = c.contact_ids.indexOf(next.id) + 1
    const connected = c.stats.connected + (call.status === 'completed' ? 1 : 0)
    const booked = c.stats.booked + (call.outcome === 'booked' ? 1 : 0)
    await update.mutateAsync({ id: c.id, patch: { stats: { ...c.stats, called, connected, booked }, status: called >= c.stats.total ? 'completed' : c.status } })
    toast.success(`Called ${next.name}`, { description: call.summary ?? undefined })
  }

  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-[15px] font-semibold">{c.name}</h3>
          <p className="truncate text-xs text-muted-foreground">{agentName}</p>
        </div>
        <StatusBadge status={c.status} />
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex justify-between text-xs">
          <span className="text-muted-foreground">{fmt.number(c.stats.called)} of {fmt.number(c.stats.total || c.contact_ids.length)} called</span>
          <span className="font-semibold tabular-nums">{pct}%</span>
        </div>
        <Progress value={pct} />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-muted/60 p-2 text-center">
        <div><div className="text-sm font-semibold tabular-nums">{fmt.number(c.stats.connected)}</div><div className="text-[10px] text-muted-foreground">Connected</div></div>
        <div><div className="text-sm font-semibold tabular-nums">{c.stats.called ? fmt.percent(connectRate, 0) : '—'}</div><div className="text-[10px] text-muted-foreground">Connect rate</div></div>
        <div><div className="text-sm font-semibold tabular-nums">{fmt.number(c.stats.booked)}</div><div className="text-[10px] text-muted-foreground">Booked</div></div>
      </div>

      <ul className="mt-4 space-y-1.5 text-xs text-muted-foreground">
        <li className="flex items-center gap-2"><CalendarClock className="size-3.5 shrink-0" aria-hidden />{c.schedule_start ? `Starts ${fmt.dateTime(c.schedule_start)}` : 'Starts on launch'} · {c.call_window.start}–{c.call_window.end} {days}</li>
        <li className="flex items-center gap-2"><Repeat className="size-3.5 shrink-0" aria-hidden />{c.retry.max_attempts === 1 ? 'No retries' : `Up to ${c.retry.max_attempts} attempts, retried after ${intervalLabel(c.retry.interval_minutes)}`}</li>
        <li className="flex items-center gap-2">
          {c.consent_confirmed ? <ShieldCheck className="size-3.5 shrink-0 text-success" aria-hidden /> : <ShieldAlert className="size-3.5 shrink-0 text-warning" aria-hidden />}
          {c.consent_confirmed ? 'Consent confirmed' : 'Consent not confirmed yet'} · {c.dnc_list.length} number{c.dnc_list.length === 1 ? '' : 's'} on the DNC list
        </li>
      </ul>

      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <Tooltip content={hint}>
          <span><Button variant="outline" size="sm" disabled={!canManage || c.status === 'completed'} onClick={onEdit}><Pencil />{c.status === 'draft' ? 'Edit & launch' : 'Edit'}</Button></span>
        </Tooltip>
        {c.status === 'running' && (
          <>
            <Tooltip content={hint}>
              <span><Button variant="outline" size="sm" disabled={!canManage} loading={update.isPending && !sim.isPending} onClick={() => setStatus('paused')}><Pause />Pause</Button></span>
            </Tooltip>
            {DEMO_TOOLS && <Tooltip content={can('voice.call') ? 'Simulate the dialler placing the next call' : permissionHint('voice.call')}>
              <span><Button variant="soft" size="sm" disabled={!can('voice.call') || contacts.isLoading} loading={sim.isPending || updateCall.isPending} onClick={() => dialNext().catch(() => undefined)}><PhoneOutgoing />Dial next</Button></span>
            </Tooltip>}
          </>
        )}
        {(c.status === 'paused' || c.status === 'scheduled') && (
          <Tooltip content={hint}>
            <span><Button variant="gradient" size="sm" disabled={!canManage || !c.consent_confirmed} onClick={() => setStatus('running')}><Play />{c.status === 'scheduled' ? 'Start now' : 'Resume'}</Button></span>
          </Tooltip>
        )}
      </div>
    </Card>
  )
}
