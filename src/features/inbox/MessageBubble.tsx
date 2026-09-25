// A single message in the thread: contact / AI / human bubbles, system events, internal notes,
// attachments (image lightbox, voice notes, files), quick replies and delivery ticks.

import { motion } from 'framer-motion'
import { AlertCircle, Bot, Check, CheckCheck, Clock, Download, FileText, Lock, Pause, Play, Sparkles, Zap } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Attachment, Message } from '@shared/types.ts'
import { Avatar } from '@/components/ui/form-controls'
import { Dialog, DialogContent, Tooltip } from '@/components/ui/overlays'
import { cn, fmt } from '@/lib/utils'

export interface SenderInfo {
  contactName: string
  aiName: string
  humanName: (id: string | null) => string
}

export function MessageBubble({ m, sender, animate }: { m: Message; sender: SenderInfo; animate: boolean }) {
  const motionProps = animate
    ? { initial: { opacity: 0, y: 10, scale: 0.98 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: { type: 'spring' as const, stiffness: 420, damping: 32 } }
    : {}

  if (m.sender_type === 'system') {
    return (
      <motion.div {...motionProps} className="flex justify-center py-1">
        <span className="inline-flex max-w-[85%] items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-center text-xs text-muted-foreground">
          <Zap className="size-3 shrink-0" />
          <span>{m.body}</span>
          <span className="shrink-0 opacity-70">· {fmt.time(m.created_at)}</span>
        </span>
      </motion.div>
    )
  }

  if (m.kind === 'note') {
    return (
      <motion.div {...motionProps} className="flex justify-end">
        <div className="w-full max-w-[min(560px,88%)] rounded-xl border border-note-border bg-note px-3.5 py-2.5 shadow-soft">
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#7a5500] dark:text-[#f5cf6e]">
            <Lock className="size-3" /> Internal note
            <span className="font-normal normal-case tracking-normal text-muted-foreground">· {sender.humanName(m.sender_id)} · {fmt.time(m.created_at)}</span>
          </div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{m.body}</p>
        </div>
      </motion.div>
    )
  }

  const inbound = m.direction === 'inbound'
  const isAi = m.sender_type === 'ai'
  const label = inbound ? sender.contactName : isAi ? sender.aiName : sender.humanName(m.sender_id)
  const role = inbound ? 'Contact' : isAi ? 'AI' : 'Human'
  const confidence = m.meta?.confidence

  const bubble = (
    <div
      className={cn(
        'relative rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-soft',
        inbound && 'rounded-bl-md border border-border/70 bg-surface',
        isAi && 'rounded-br-md border border-accent/40 bg-accent-soft',
        !inbound && !isAi && 'rounded-br-md bg-primary-soft ring-1 ring-primary/25',
      )}
    >
      {m.kind === 'template' && (
        <div className="mb-1.5 inline-flex items-center gap-1 rounded-md bg-surface/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          <FileText className="size-3" /> Template · {m.meta?.template}
        </div>
      )}
      {m.attachments.length > 0 && (
        <div className={cn('space-y-2', m.body && 'mb-2')}>
          {m.attachments.map((a, i) => <AttachmentView key={i} a={a} seed={m.id + i} />)}
        </div>
      )}
      {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
    </div>
  )

  return (
    <motion.div {...motionProps} className={cn('group flex items-end gap-2', inbound ? 'justify-start' : 'justify-end')}>
      {inbound && <Avatar name={sender.contactName} size={28} className="mb-5" />}
      <div className={cn('flex min-w-0 max-w-[min(560px,80%)] flex-col', inbound ? 'items-start' : 'items-end')}>
        <div className={cn('mb-1 flex items-center gap-1.5 px-1 text-[11px]', inbound ? '' : 'flex-row-reverse')}>
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-1.5 py-px font-semibold',
              inbound && 'bg-muted text-muted-foreground',
              isAi && 'bg-accent text-dark',
              !inbound && !isAi && 'bg-primary text-dark',
            )}
          >
            {isAi && <Bot className="size-3" />}
            {role}
          </span>
          <span className="truncate font-medium text-muted-foreground">{label}</span>
        </div>
        {isAi && confidence != null ? (
          <Tooltip content={<span className="inline-flex items-center gap-1"><Sparkles className="size-3" /> AI confidence {Math.round(confidence * 100)}%{m.meta?.knowledge_ids?.length ? ` · ${m.meta.knowledge_ids.length} knowledge sources` : ''}</span>}>
            {bubble}
          </Tooltip>
        ) : bubble}
        {m.meta?.quick_replies && m.meta.quick_replies.length > 0 && (
          <div className="mt-1.5 flex flex-wrap justify-end gap-1.5">
            {m.meta.quick_replies.map((q) => (
              <span key={q} className="rounded-full border border-accent/50 bg-surface px-2.5 py-1 text-xs font-medium text-[#245e93] dark:text-accent">{q}</span>
            ))}
          </div>
        )}
        <div className={cn('mt-1 flex items-center gap-1 px-1 text-[11px] text-muted-foreground', inbound ? '' : 'flex-row-reverse')}>
          <span>{fmt.time(m.created_at)}</span>
          {!inbound && <StatusTick status={m.status} />}
          {isAi && confidence != null && <span className="opacity-0 transition group-hover:opacity-100">· {Math.round(confidence * 100)}% confident</span>}
        </div>
      </div>
    </motion.div>
  )
}

function StatusTick({ status }: { status: Message['status'] }) {
  const map = {
    queued: { icon: Clock, label: 'Queued', cls: '' },
    sent: { icon: Check, label: 'Sent', cls: '' },
    delivered: { icon: CheckCheck, label: 'Delivered', cls: '' },
    read: { icon: CheckCheck, label: 'Read', cls: 'text-[#2b6cb0] dark:text-accent' },
    failed: { icon: AlertCircle, label: 'Failed to send', cls: 'text-danger' },
  }[status]
  const I = map.icon
  return (
    <span className={cn('inline-flex items-center gap-0.5', map.cls)} title={map.label}>
      <I className="size-3.5" aria-hidden />
      <span className="sr-only">{map.label}</span>
      {status === 'failed' && <span>Failed</span>}
    </span>
  )
}

function AttachmentView({ a, seed }: { a: Attachment; seed: string }) {
  if (a.type === 'image') return <ImageAttachment a={a} />
  if (a.type === 'audio') return <VoiceNote a={a} seed={seed} />
  return (
    <a href={a.url || undefined} download={a.name} className="flex min-w-[220px] items-center gap-3 rounded-xl border border-border/70 bg-surface px-3 py-2.5 transition hover:bg-muted">
      <span className="flex size-9 items-center justify-center rounded-lg bg-primary-soft"><FileText className="size-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{a.name}</span>
        <span className="block text-xs text-muted-foreground">{a.size ? fmt.bytes(a.size) : a.type.toUpperCase()}</span>
      </span>
      <Download className="size-4 text-muted-foreground" />
    </a>
  )
}

function ImageAttachment({ a }: { a: Attachment }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)} className="block overflow-hidden rounded-xl focus-visible:outline-2 focus-visible:outline-ring" aria-label={`View ${a.name}`}>
        <img src={a.url} alt={a.name} loading="lazy" className="max-h-64 w-full max-w-[280px] object-cover transition hover:scale-[1.02]" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="xl" title={a.name} description={a.size ? fmt.bytes(a.size) : undefined}>
          <div className="flex items-center justify-center bg-dark/5 p-4">
            <img src={a.url} alt={a.name} className="max-h-[70vh] w-auto rounded-lg object-contain" />
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

function VoiceNote({ a, seed }: { a: Attachment; seed: string }) {
  const duration = a.duration ?? 12
  const [playing, setPlaying] = useState(false)
  const [pos, setPos] = useState(0)
  const audio = useRef<HTMLAudioElement>(null)
  const bars = useRef<number[]>(null)
  if (!bars.current) {
    let h = hash(seed)
    bars.current = Array.from({ length: 32 }, () => {
      h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0
      return 0.25 + (h % 1000) / 1333
    })
  }

  // Real file when available; otherwise a simulated playback for mock voice notes.
  useEffect(() => {
    if (!playing || a.url) return
    const t = setInterval(() => {
      setPos((p) => {
        if (p + 0.1 >= duration) {
          setPlaying(false)
          return 0
        }
        return p + 0.1
      })
    }, 100)
    return () => clearInterval(t)
  }, [playing, a.url, duration])

  const toggle = () => {
    if (a.url && audio.current) {
      if (playing) audio.current.pause()
      else void audio.current.play()
    }
    setPlaying((p) => !p)
  }
  const progress = pos / duration

  return (
    <div className="flex min-w-[230px] items-center gap-3">
      {a.url && <audio ref={audio} src={a.url} onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)} onEnded={() => { setPlaying(false); setPos(0) }} />}
      <button onClick={toggle} aria-label={playing ? 'Pause voice note' : 'Play voice note'} className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-dark shadow-soft transition hover:bg-secondary">
        {playing ? <Pause className="size-4" fill="currentColor" /> : <Play className="ml-0.5 size-4" fill="currentColor" />}
      </button>
      <div className="flex h-8 flex-1 items-center gap-[2px]" aria-hidden>
        {bars.current.map((b, i) => (
          <span
            key={i}
            className={cn('w-[3px] rounded-full transition-colors', i / bars.current!.length <= progress ? 'bg-primary' : 'bg-muted-foreground/35')}
            style={{ height: `${b * 100}%` }}
          />
        ))}
      </div>
      <span className="w-9 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{fmtClock(playing || pos > 0 ? pos : duration)}</span>
    </div>
  )
}

const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function TypingIndicator({ who, name }: { who: 'ai' | 'contact'; name: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 4 }}
      className={cn('flex items-center gap-2', who === 'ai' ? 'justify-end' : 'justify-start')}
      role="status"
      aria-live="polite"
    >
      <div className={cn('flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-xs font-medium shadow-soft', who === 'ai' ? 'rounded-br-md border border-accent/40 bg-accent-soft' : 'rounded-bl-md border border-border/70 bg-surface')}>
        {who === 'ai' && <Bot className="size-3.5" />}
        <span className="text-muted-foreground">{who === 'ai' ? 'AI is typing…' : `${name} is typing…`}</span>
        <span className="flex gap-1">
          {[0, 1, 2].map((i) => <span key={i} className="size-1.5 rounded-full bg-current opacity-60 animate-[typing_1.2s_ease-in-out_infinite]" style={{ animationDelay: `${i * 0.15}s` }} />)}
        </span>
      </div>
    </motion.div>
  )
}
