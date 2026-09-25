// Small building blocks shared across the AI agent screens.

import { motion } from 'framer-motion'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter, Popover, PopoverContent, PopoverTrigger } from '@/components/ui/overlays'
import { cn } from '@/lib/utils'
import { AGENT_EMOJIS } from './lib'

export function AgentAvatar({ emoji, size = 44, className, active }: { emoji: string; size?: number; className?: string; active?: boolean }) {
  return (
    <span className={cn('relative inline-flex shrink-0 items-center justify-center rounded-2xl bg-brand-gradient shadow-soft', className)} style={{ width: size, height: size, fontSize: size * 0.5 }}>
      <span aria-hidden>{emoji || '🤖'}</span>
      {active && <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full bg-success ring-2 ring-surface" aria-label="Active" />}
    </span>
  )
}

export function EmojiPicker({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" disabled={disabled} aria-label="Choose avatar" className="rounded-2xl transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60">
          <AgentAvatar emoji={value} size={56} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72">
        <p className="mb-2 text-xs font-semibold text-muted-foreground">Choose an avatar</p>
        <div className="grid grid-cols-8 gap-1">
          {AGENT_EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => { onChange(e); setOpen(false) }}
              className={cn('flex size-8 items-center justify-center rounded-lg text-lg transition hover:bg-muted', value === e && 'bg-primary-soft ring-1 ring-primary')}
              aria-label={`Avatar ${e}`}
            >
              {e}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function ConfidenceMeter({ value, className }: { value: number | null; className?: string }) {
  if (value == null) return <span className={cn('text-xs text-muted-foreground', className)}>Scripted reply</span>
  const pct = Math.round(value * 100)
  const tone = value >= 0.75 ? 'bg-success' : value >= 0.55 ? 'bg-warning' : 'bg-danger'
  const label = value >= 0.75 ? 'High' : value >= 0.55 ? 'Medium' : 'Low'
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted" role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="AI confidence">
        <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.5, ease: 'easeOut' }} className={cn('h-full rounded-full', tone)} />
      </div>
      <span className="text-xs font-semibold tabular-nums">{pct}%</span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  )
}

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel = 'Confirm', destructive, onConfirm, loading }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description: ReactNode; confirmLabel?: string; destructive?: boolean; onConfirm: () => void; loading?: boolean }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title} size="sm">
        <DialogBody><p className="text-sm text-muted-foreground">{description}</p></DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant={destructive ? 'destructive' : 'default'} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Keyword/answer chips editor. */
export function ChipsInput({ value, onChange, placeholder, disabled, ariaLabel }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; disabled?: boolean; ariaLabel?: string }) {
  const [draft, setDraft] = useState('')
  const commit = () => {
    const parts = draft.split(',').map((s) => s.trim()).filter(Boolean)
    if (!parts.length) return
    onChange([...new Set([...value, ...parts])])
    setDraft('')
  }
  return (
    <div className={cn('flex min-h-10 flex-wrap items-center gap-1.5 rounded-[10px] border border-input bg-surface px-2 py-1.5 focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring', disabled && 'opacity-60')}>
      {value.map((k) => (
        <span key={k} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
          {k}
          {!disabled && (
            <button type="button" onClick={() => onChange(value.filter((x) => x !== k))} className="rounded-full text-muted-foreground hover:text-foreground" aria-label={`Remove ${k}`}>×</button>
          )}
        </span>
      ))}
      <input
        value={draft}
        disabled={disabled}
        aria-label={ariaLabel ?? placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); commit() }
          if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1))
        }}
        onBlur={commit}
        placeholder={value.length ? '' : placeholder}
        className="min-w-24 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
      />
    </div>
  )
}
