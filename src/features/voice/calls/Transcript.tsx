import { motion } from 'framer-motion'
import { Bot, UserRound, UsersRound } from 'lucide-react'
import type { TranscriptLine } from '@shared/types.ts'
import { cn } from '@/lib/utils'
import { clock } from '../lib'

const SPEAKER = {
  agent: { label: 'AI agent', icon: Bot, bubble: 'bg-primary-soft', align: '' },
  human: { label: 'Team member', icon: UsersRound, bubble: 'bg-accent-soft', align: '' },
  contact: { label: 'Caller', icon: UserRound, bubble: 'bg-muted', align: 'flex-row-reverse text-right' },
} as const

/** Speaker-labelled transcript. `activeT` highlights the line being played; `onSeek` jumps to a line. */
export function Transcript({ lines, contactName, activeT, onSeek, animate }: { lines: TranscriptLine[]; contactName?: string; activeT?: number; onSeek?: (t: number) => void; animate?: boolean }) {
  const activeIdx = activeT == null ? -1 : lines.reduce((acc, l, i) => (l.t <= activeT ? i : acc), -1)
  return (
    <ol className="space-y-3" aria-label="Call transcript">
      {lines.map((l, i) => {
        const s = SPEAKER[l.speaker]
        const Icon = s.icon
        const name = l.speaker === 'contact' ? (contactName ?? s.label) : s.label
        return (
          <motion.li
            key={`${l.t}-${i}`}
            initial={animate ? { opacity: 0, y: 6 } : false}
            animate={{ opacity: 1, y: 0 }}
            className={cn('flex items-start gap-2.5', s.align)}
          >
            <span className="mt-4 flex size-7 shrink-0 items-center justify-center rounded-full bg-muted" aria-hidden><Icon className="size-3.5" /></span>
            <div className="min-w-0 max-w-[85%]">
              <div className="mb-0.5 flex items-center gap-2 text-[11px] text-muted-foreground" style={{ justifyContent: l.speaker === 'contact' ? 'flex-end' : undefined }}>
                <span className="font-semibold text-foreground">{name}</span>
                {onSeek ? (
                  <button type="button" onClick={() => onSeek(l.t)} className="tabular-nums hover:text-foreground hover:underline" aria-label={`Play from ${clock(l.t)}`}>{clock(l.t)}</button>
                ) : (
                  <span className="tabular-nums">{clock(l.t)}</span>
                )}
              </div>
              <p className={cn('rounded-2xl px-3.5 py-2 text-left text-sm transition', s.bubble, i === activeIdx && 'ring-2 ring-primary/60')}>{l.text}</p>
            </div>
          </motion.li>
        )
      })}
    </ol>
  )
}
