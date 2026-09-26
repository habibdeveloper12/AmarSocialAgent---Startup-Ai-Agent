// Small building blocks shared across the voice screens.

import { AudioLines, PhoneCall } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { Call } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/overlays'
import { Badge } from '@/components/ui/primitives'
import { useInvoke } from '@/data/hooks'
import { DEMO_TOOLS } from '@/data/backend'
import { permissionHint } from '@/lib/permissions'
import { cn } from '@/lib/utils'
import { OUTCOMES, SENTIMENT } from './lib'

export function VoiceAvatar({ size = 44, active, className }: { size?: number; active?: boolean; className?: string }) {
  return (
    <span className={cn('relative inline-flex shrink-0 items-center justify-center rounded-2xl bg-brand-gradient text-dark shadow-soft', className)} style={{ width: size, height: size }}>
      <AudioLines style={{ width: size * 0.45, height: size * 0.45 }} aria-hidden />
      {active && <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full bg-success ring-2 ring-surface" aria-label="Active" />}
    </span>
  )
}

export function OutcomeBadge({ outcome }: { outcome: Call['outcome'] }) {
  if (!outcome) return <span className="text-xs text-muted-foreground">—</span>
  const o = OUTCOMES[outcome]
  const Icon = o.icon
  return <Badge variant={o.variant}><Icon />{o.label}</Badge>
}

export function SentimentLabel({ sentiment, className }: { sentiment: Call['sentiment']; className?: string }) {
  if (!sentiment) return <span className={cn('text-xs text-muted-foreground', className)}>—</span>
  const s = SENTIMENT[sentiment]
  const Icon = s.icon
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium', className)}>
      <Icon className={cn('size-4', s.className)} aria-hidden />
      {s.label}
    </span>
  )
}

/** Runs the `voice` simulate-call handler: creates a finished AI call with transcript and summary. */
export function useSimulateCall() {
  return useInvoke<Call>('voice', { success: (c) => `Simulated call finished — ${OUTCOMES[c.outcome ?? 'resolved']?.label.toLowerCase() ?? 'done'}`, invalidate: ['calls', 'notifications'] })
}

export function SimulateCallButton({ voiceAgentId, variant = 'outline', size, openAfter = true, onDone }: { voiceAgentId?: string; variant?: 'outline' | 'gradient' | 'soft'; size?: 'sm' | 'default'; openAfter?: boolean; onDone?: (c: Call) => void }) {
  const { can } = useWorkspace()
  const navigate = useNavigate()
  const sim = useSimulateCall()
  const allowed = can('voice.call')
  if (!DEMO_TOOLS) return null
  return (
    <Tooltip content={allowed ? 'Create a realistic AI call with transcript, summary and outcome' : permissionHint('voice.call')}>
      <span>
        <Button
          variant={variant}
          size={size}
          disabled={!allowed}
          loading={sim.isPending}
          onClick={() => sim.mutate({ action: 'simulate-call', voiceAgentId }, { onSuccess: (c) => { onDone?.(c); if (openAfter) navigate(`/voice/calls/${c.id}`) } })}
        >
          <PhoneCall />Simulate call
        </Button>
      </span>
    </Tooltip>
  )
}
