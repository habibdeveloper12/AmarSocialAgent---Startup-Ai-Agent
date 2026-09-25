// Multi-select of publishing channels. Channels that can't post (messaging-only) or are unhealthy are shown disabled
// with the reason in a tooltip.

import { motion } from 'framer-motion'
import { AlertTriangle, Check, Clock } from 'lucide-react'
import { CHANNELS } from '@shared/channels.ts'
import type { Channel } from '@shared/types.ts'
import { CapabilityGate, ChannelIcon } from '@/components/channel'
import { Tooltip } from '@/components/ui/overlays'
import { cn, fmt } from '@/lib/utils'
import { channelProblem, channelUsable } from './lib'

export function ChannelPicker({ channels, selected, onChange, disabled }: { channels: Channel[]; selected: string[]; onChange: (ids: string[]) => void; disabled?: boolean }) {
  const posting = channels.filter((c) => CHANNELS[c.type].capabilities.can_post)
  const messaging = channels.filter((c) => !CHANNELS[c.type].capabilities.can_post)
  const usable = posting.filter(channelUsable)
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])
  const allOn = usable.length > 0 && usable.every((c) => selected.includes(c.id))

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">{selected.length ? `${selected.length} selected` : 'Choose where to publish'}</span>
        {usable.length > 1 && (
          <button type="button" disabled={disabled} onClick={() => onChange(allOn ? [] : usable.map((c) => c.id))} className="text-xs font-semibold text-[#2b6cb0] hover:underline disabled:opacity-50 dark:text-accent">
            {allOn ? 'Clear all' : 'Select all'}
          </button>
        )}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {posting.map((c) => {
          const problem = channelProblem(c)
          const on = selected.includes(c.id)
          const btn = (
            <button
              type="button"
              disabled={disabled || !!problem}
              onClick={() => toggle(c.id)}
              aria-pressed={on}
              className={cn(
                'relative flex w-full items-center gap-2.5 rounded-xl border p-2.5 text-left transition focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed',
                on ? 'border-primary bg-primary-soft' : 'border-border bg-surface hover:border-muted-foreground/40',
                problem && 'opacity-60',
              )}
            >
              <span className="relative">
                <ChannelIcon type={c.type} size={32} />
                {c.status === 'error' && <AlertTriangle className="absolute -bottom-1 -right-1 size-3.5 rounded-full bg-surface text-danger" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold">{c.name}</span>
                <span className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                  {problem ? <span className="text-[#a3271e] dark:text-[#ff9b92]">Reconnect needed</span> : c.status === 'expiring' ? <><Clock className="size-3" /> Token expiring</> : <>{CHANNELS[c.type].shortLabel} · {fmt.compact(c.followers)} followers</>}
                </span>
              </span>
              <motion.span
                initial={false}
                animate={{ scale: on ? 1 : 0.6, opacity: on ? 1 : 0 }}
                className="flex size-5 items-center justify-center rounded-full bg-primary text-dark"
              >
                <Check className="size-3.5" strokeWidth={3} />
              </motion.span>
            </button>
          )
          return problem ? <Tooltip key={c.id} content={problem}><span className="block">{btn}</span></Tooltip> : <div key={c.id}>{btn}</div>
        })}
      </div>
      {messaging.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] text-muted-foreground">Can’t publish to:</span>
          {messaging.map((c) => (
            <CapabilityGate key={c.id} channel={c.type} capability="can_post">
              <button type="button" disabled className="inline-flex items-center gap-1.5 rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                <ChannelIcon type={c.type} size={16} rounded="full" />{CHANNELS[c.type].shortLabel}
              </button>
            </CapabilityGate>
          ))}
        </div>
      )}
    </div>
  )
}
