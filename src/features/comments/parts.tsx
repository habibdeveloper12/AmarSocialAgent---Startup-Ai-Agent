// Small presentational pieces shared by the feed and the rules tab.

import { CheckCheck, Clock, EyeOff, Trash2 } from 'lucide-react'
import type * as React from 'react'
import type { Comment, Sentiment } from '@shared/types.ts'
import { Tooltip } from '@/components/ui/overlays'
import { Badge } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import { SENTIMENT_META } from './lib'

export function SentimentBadge({ sentiment, className }: { sentiment: Sentiment; className?: string }) {
  const m = SENTIMENT_META[sentiment]
  const Icon = m.icon
  return (
    <Badge variant={m.tone} className={className}>
      <Icon aria-hidden />
      {m.label}
    </Badge>
  )
}

const STATUS: Record<Comment['status'], { label: string; icon: typeof Clock; variant: 'warning' | 'success' | 'muted' | 'danger' }> = {
  unreplied: { label: 'Awaiting reply', icon: Clock, variant: 'warning' },
  replied: { label: 'Replied', icon: CheckCheck, variant: 'success' },
  hidden: { label: 'Hidden', icon: EyeOff, variant: 'muted' },
  deleted: { label: 'Deleted', icon: Trash2, variant: 'danger' },
}

export function CommentStatusBadge({ status }: { status: Comment['status'] }) {
  const s = STATUS[status]
  const Icon = s.icon
  return (
    <Badge variant={s.variant}>
      <Icon aria-hidden />
      {s.label}
    </Badge>
  )
}

/** Wraps a control the user lacks permission for (the control itself must already be disabled). */
export function Gated({ allowed, hint, children, className }: { allowed: boolean; hint: string; children: React.ReactNode; className?: string }) {
  if (allowed) return <>{children}</>
  return (
    <Tooltip content={hint}>
      <span tabIndex={0} className={cn('inline-flex rounded-[10px] focus-visible:outline-2 focus-visible:outline-ring', className)}>
        {children}
      </span>
    </Tooltip>
  )
}

/** Highlights case-insensitive occurrences of `needle` inside `text`. */
export function Highlight({ text, needle }: { text: string; needle?: string | null }) {
  if (!needle) return <>{text}</>
  const i = text.toLowerCase().indexOf(needle.toLowerCase())
  if (i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-primary-soft px-0.5 font-semibold text-foreground">{text.slice(i, i + needle.length)}</mark>
      {text.slice(i + needle.length)}
    </>
  )
}
