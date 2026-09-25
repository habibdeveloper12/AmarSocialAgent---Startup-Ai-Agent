import { Grid3x3, Mic, MicOff, Pause, PhoneForwarded, PhoneOff, Play, UserRound } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { useWorkspace } from '@/app/session'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/form-controls'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/overlays'
import { Textarea } from '@/components/ui/primitives'
import { useInsert, useList } from '@/data/hooks'
import { cn } from '@/lib/utils'
import { callCost, clock } from '../lib'
import type { LiveSession } from './Softphone'

type Phase = 'ringing' | 'connected'

function CtrlButton({ on, onClick, label, children, disabled }: { on?: boolean; onClick?: () => void; label: string; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      aria-label={label}
      className={cn('flex flex-col items-center gap-1.5 text-xs font-medium transition disabled:opacity-50', on ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}
    >
      <span className={cn('flex size-14 items-center justify-center rounded-full transition [&_svg]:size-5', on ? 'bg-accent text-accent-foreground' : 'bg-muted')}>{children}</span>
      {label}
    </button>
  )
}

/** In-call controls. Telephony audio is mocked; state (mute, hold, transfer, notes) is local. */
export function ActiveCall({ session, userId, onEnded }: { session: LiveSession; userId: string | null; onEnded: () => void }) {
  const { members } = useWorkspace()
  const teams = useList('teams')
  const insert = useInsert('calls')
  const [phase, setPhase] = useState<Phase>('ringing')
  const [connectedAt, setConnectedAt] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [muted, setMuted] = useState(false)
  const [held, setHeld] = useState(false)
  const [pad, setPad] = useState(false)
  const [dtmf, setDtmf] = useState('')
  const [notes, setNotes] = useState('')
  const [transferred, setTransferred] = useState<string | null>(null)

  useEffect(() => {
    const t = setTimeout(() => { setPhase('connected'); setConnectedAt(Date.now()) }, 2200)
    return () => clearTimeout(t)
  }, [])
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [])

  const elapsed = connectedAt ? Math.max(0, Math.floor((now - connectedAt) / 1000)) : 0
  const name = session.contact?.name ?? session.to

  const hangUp = async () => {
    const duration = elapsed
    await insert.mutateAsync({
      contact_id: session.contact?.id ?? null, voice_agent_id: null, phone_number_id: null, campaign_id: null, direction: 'outbound',
      status: duration > 0 ? 'completed' : 'missed', outcome: transferred ? 'transferred' : duration > 0 ? 'resolved' : 'no_answer', handled_by: 'human', agent_user_id: userId,
      use_case: 'manual', from_number: session.from, to_number: session.to, started_at: new Date(session.startedAt).toISOString(), duration_sec: duration, cost: callCost(duration),
      recording_url: duration > 0 ? 'mock://recording' : null, transcript: [], summary: duration > 0 ? `Manual call${transferred ? `, transferred to ${transferred}` : ''}.` : null, sentiment: null, notes: notes.trim() || null,
    })
    toast.success(duration > 0 ? `Call ended · ${clock(duration)}` : 'Call cancelled', { description: notes.trim() ? 'Your notes were saved to the call log.' : undefined })
    onEnded()
  }

  const transfer = (label: string) => {
    setTransferred(label)
    toast.success(`Transferring to ${label}`, { description: 'Warm transfer — you’ll stay on the line until they pick up. (Demo)' })
  }

  return (
    <div className="space-y-5 text-center">
      <div className="flex flex-col items-center gap-2">
        {session.contact ? (
          <Avatar name={name} size={64} />
        ) : (
          <span className="flex size-16 items-center justify-center rounded-full bg-muted" aria-hidden><UserRound className="size-7 text-muted-foreground" /></span>
        )}
        <div>
          <div className="text-lg font-semibold tabular-nums">{name}</div>
          <div className="text-xs tabular-nums text-muted-foreground">{session.contact ? `${session.to} · ` : ''}from {session.from}</div>
        </div>
        <div className="flex items-center gap-2 text-sm" aria-live="polite">
          <span className={cn('size-2 rounded-full', phase === 'ringing' ? 'animate-pulse bg-warning' : held ? 'bg-warning' : 'bg-success')} aria-hidden />
          <span className="font-medium">{phase === 'ringing' ? 'Ringing…' : held ? 'On hold' : transferred ? `Transferring to ${transferred}` : 'Connected'}</span>
          {phase === 'connected' && <span className="tabular-nums text-muted-foreground">{clock(elapsed)}</span>}
        </div>
      </div>

      {pad ? (
        <div className="space-y-2">
          <div className="h-6 text-lg font-semibold tabular-nums tracking-widest">{dtmf || ' '}</div>
          <div className="mx-auto grid max-w-[220px] grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((k) => (
              <button key={k} type="button" onClick={() => setDtmf((d) => (d + k).slice(-14))} aria-label={`Send tone ${k}`} className="flex h-11 items-center justify-center rounded-xl bg-muted font-semibold hover:bg-muted/70">{k}</button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap justify-center gap-4">
        <CtrlButton on={muted} onClick={() => setMuted((m) => !m)} label={muted ? 'Unmute' : 'Mute'} disabled={phase !== 'connected'}>{muted ? <MicOff /> : <Mic />}</CtrlButton>
        <CtrlButton on={held} onClick={() => setHeld((h) => !h)} label={held ? 'Resume' : 'Hold'} disabled={phase !== 'connected'}>{held ? <Play /> : <Pause />}</CtrlButton>
        <CtrlButton on={pad} onClick={() => setPad((p) => !p)} label="Keypad" disabled={phase !== 'connected'}><Grid3x3 /></CtrlButton>
        <Popover>
          <PopoverTrigger asChild>
            <span><CtrlButton on={!!transferred} label="Transfer" disabled={phase !== 'connected'}><PhoneForwarded /></CtrlButton></span>
          </PopoverTrigger>
          <PopoverContent align="center" className="w-64">
            <p className="mb-1 px-2 text-xs font-semibold text-muted-foreground">Teams</p>
            {(teams.data ?? []).map((t) => (
              <button key={t.id} type="button" onClick={() => transfer(t.name)} className="block w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted">{t.name}</button>
            ))}
            <p className="mb-1 mt-2 px-2 text-xs font-semibold text-muted-foreground">People</p>
            {members.filter((m) => m.user_id !== userId).map((m) => (
              <button key={m.id} type="button" onClick={() => transfer(m.profile?.full_name ?? 'Team member')} className="block w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted">{m.profile?.full_name ?? 'Team member'}</button>
            ))}
          </PopoverContent>
        </Popover>
      </div>

      <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Call notes — saved to the call log when you hang up" aria-label="Call notes" className="text-left" />

      <Button variant="destructive" size="lg" className="h-14 w-full max-w-[280px] rounded-full text-base" loading={insert.isPending} onClick={hangUp}>
        <PhoneOff />{phase === 'ringing' ? 'Cancel' : 'Hang up'}
      </Button>
    </div>
  )
}
