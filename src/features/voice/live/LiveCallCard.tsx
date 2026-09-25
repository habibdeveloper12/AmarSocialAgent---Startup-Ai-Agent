import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDownLeft, ArrowUpRight, Headphones, MessageCircleMore, PhoneForwarded, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import type { Call } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from '@/components/ui/overlays'
import { Badge, Card, Input } from '@/components/ui/primitives'
import { permissionHint } from '@/lib/permissions'
import { cn } from '@/lib/utils'
import { Transcript } from '../calls/Transcript'
import { useContacts } from '../hooks'
import { clock, USE_CASE_LABEL } from '../lib'
import { OutcomeBadge, SentimentLabel } from '../parts'

export interface LiveCall {
  key: string
  call: Call
  startedAt: number
  fresh?: boolean
  done?: boolean
}

/** Replay speed: transcript seconds per real second. */
const SPEED = 1.6

export function LiveCallCard({ live, agentName, onDone, onDismiss }: { live: LiveCall; agentName: string; onDone: () => void; onDismiss: () => void }) {
  const { can } = useWorkspace()
  const contacts = useContacts()
  const c = live.call
  const [now, setNow] = useState(() => Date.now())
  const [listening, setListening] = useState(false)
  const [whisper, setWhisper] = useState('')
  const [takenOver, setTakenOver] = useState<number | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const last = c.transcript[c.transcript.length - 1]
  const endT = (last?.t ?? 0) + 4

  const frozenAt = takenOver ?? (live.done ? live.startedAt + (endT / SPEED) * 1000 : null)
  const elapsed = Math.max(0, (((frozenAt ?? now) - live.startedAt) / 1000) * SPEED)
  const shown = c.transcript.filter((l) => l.t <= elapsed)
  const next = c.transcript[shown.length]
  const finished = live.done || elapsed >= endT
  const name = contacts.nameOf(c.contact_id)
  const Dir = c.direction === 'inbound' ? ArrowDownLeft : ArrowUpRight

  useEffect(() => {
    if (live.done || takenOver) return
    const t = setInterval(() => setNow(Date.now()), 400)
    return () => clearInterval(t)
  }, [live.done, takenOver])

  useEffect(() => {
    if (finished && !live.done && !takenOver) onDone()
  }, [finished, live.done, takenOver, onDone])

  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [shown.length])

  const sendWhisper = () => {
    if (!whisper.trim()) return
    toast.success('Whisper sent to the AI agent', { description: `“${whisper.trim()}”` })
    setWhisper('')
  }

  return (
    <Card className={cn('flex flex-col overflow-hidden', live.fresh && !finished && 'ring-2 ring-primary/40')}>
      <div className="flex items-start justify-between gap-3 border-b border-border/70 px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-[15px] font-semibold">{name}</span>
            {!finished && !takenOver && <Badge variant="danger"><span className="size-1.5 animate-pulse rounded-full bg-current" aria-hidden />Live</Badge>}
            {takenOver && <Badge variant="info">You’re on the call</Badge>}
            {finished && !takenOver && <StatusBadge status="completed" />}
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Dir className="size-3.5" aria-hidden />{c.direction === 'inbound' ? 'Inbound' : 'Outbound'}{c.use_case !== 'inbound' ? ` · ${USE_CASE_LABEL[c.use_case]}` : ''} · {agentName}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-sm font-semibold tabular-nums" aria-label="Call time">{clock(Math.min(elapsed, endT))}</span>
          {finished && <Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={onDismiss}><X /></Button>}
        </div>
      </div>

      <div ref={scroller} className="h-72 overflow-y-auto bg-muted/30 px-4 py-3" aria-live="polite">
        <Transcript lines={shown} contactName={name} animate />
        <AnimatePresence>
          {!finished && !takenOver && next && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className={cn('mt-3 flex items-center gap-2 text-xs text-muted-foreground', next.speaker === 'contact' && 'justify-end')}>
              <span className="flex gap-1" aria-hidden>
                {[0, 1, 2].map((i) => <span key={i} className="size-1.5 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${i * 120}ms` }} />)}
              </span>
              {next.speaker === 'contact' ? `${name.split(' ')[0]} is speaking` : 'AI is speaking'}
            </motion.div>
          )}
        </AnimatePresence>
        {takenOver && <p className="mt-3 rounded-xl bg-accent-soft px-3 py-2 text-xs">You’ve taken over. The AI has dropped off and the caller is connected to your softphone. (Demo)</p>}
      </div>

      {finished && !takenOver ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-3"><OutcomeBadge outcome={c.outcome} /><SentimentLabel sentiment={c.sentiment} /></div>
          <Button variant="outline" size="sm" asChild><Link to={`/voice/calls/${c.id}`}>View call</Link></Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          <Button variant={listening ? 'accent' : 'outline'} size="sm" aria-pressed={listening} disabled={!!takenOver} onClick={() => setListening((v) => !v)}>
            <Headphones />{listening ? 'Listening…' : 'Listen in'}
          </Button>
          {listening && (
            <span className="flex h-5 items-end gap-0.5" aria-hidden>
              {[0, 1, 2, 3, 4].map((i) => <span key={i} className="w-1 animate-pulse rounded-full bg-accent" style={{ height: `${40 + ((i * 29) % 60)}%`, animationDelay: `${i * 100}ms` }} />)}
            </span>
          )}
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" disabled={!can('voice.call') || !!takenOver}><MessageCircleMore />Whisper</Button>
            </PopoverTrigger>
            <PopoverContent className="w-72">
              <p className="mb-2 text-xs text-muted-foreground">Only the AI hears this. It adjusts its next reply.</p>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); sendWhisper() }}>
                <Input autoFocus value={whisper} onChange={(e) => setWhisper(e.target.value)} placeholder="e.g. Offer the 3 pm slot" aria-label="Whisper to the AI agent" />
                <Button type="submit" size="sm" disabled={!whisper.trim()}>Send</Button>
              </form>
            </PopoverContent>
          </Popover>
          <Tooltip content={can('voice.call') ? 'Join the call and drop the AI' : permissionHint('voice.call')}>
            <span className="ml-auto">
              <Button variant="gradient" size="sm" disabled={!can('voice.call') || !!takenOver} onClick={() => { setTakenOver(Date.now()); toast.success(`You’re now speaking with ${name}`) }}>
                <PhoneForwarded />Take over
              </Button>
            </span>
          </Tooltip>
        </div>
      )}
    </Card>
  )
}
