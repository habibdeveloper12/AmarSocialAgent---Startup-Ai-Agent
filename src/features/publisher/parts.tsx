// Small shared presentational pieces for the publisher.

import { AlertTriangle, CheckCircle2, Clock, FileEdit, Hourglass, Repeat, ThumbsUp } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { CHANNELS } from '@shared/channels.ts'
import type { Channel, MediaAsset, Post, PostStatus, PostTarget } from '@shared/types.ts'
import { ChannelIcon } from '@/components/channel'
import { Tooltip } from '@/components/ui/overlays'
import { cn, fmt } from '@/lib/utils'
import { STATUS_DOT, STATUS_LABEL } from './lib'

export const STATUS_ICON: Record<PostStatus, LucideIcon> = {
  draft: FileEdit,
  pending_approval: Hourglass,
  approved: ThumbsUp,
  scheduled: Clock,
  published: CheckCircle2,
  failed: AlertTriangle,
}

export function StatusPill({ status, className }: { status: PostStatus; className?: string }) {
  const Icon = STATUS_ICON[status]
  return (
    <span className={cn('inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground', className)}>
      <span className={cn('size-1.5 rounded-full', STATUS_DOT[status])} />
      <Icon className="size-3" />
      {STATUS_LABEL[status]}
    </span>
  )
}

export function ChannelStack({ targets, channelById, size = 18, max = 4 }: { targets: PostTarget[]; channelById: Map<string, Channel>; size?: number; max?: number }) {
  const shown = targets.slice(0, max)
  return (
    <span className="flex -space-x-1.5">
      {shown.map((t) => {
        const ch = channelById.get(t.channel_id)
        return (
          <Tooltip key={t.id} content={`${ch?.name ?? CHANNELS[t.channel_type].shortLabel} · ${STATUS_LABEL[(t.status === 'pending' ? 'draft' : t.status === 'publishing' ? 'scheduled' : t.status) as PostStatus]}`}>
            <span className={cn('relative rounded-full ring-2 ring-surface', t.status === 'failed' && 'ring-danger')}>
              <ChannelIcon type={t.channel_type} size={size} rounded="full" />
            </span>
          </Tooltip>
        )
      })}
      {targets.length > max && <span className="flex items-center justify-center rounded-full bg-muted text-[10px] font-semibold ring-2 ring-surface" style={{ width: size, height: size }}>+{targets.length - max}</span>}
    </span>
  )
}

/** Compact calendar card for a post. */
export function PostChip({ post, targets, channelById, thumb, onClick, compact, dragging }: {
  post: Post
  targets: PostTarget[]
  channelById: Map<string, Channel>
  thumb?: MediaAsset
  onClick?: () => void
  compact?: boolean
  dragging?: boolean
}) {
  const first = targets[0]
  const colour = first ? CHANNELS[first.channel_type].colour : 'var(--border)'
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group/chip flex w-full items-start gap-1.5 rounded-lg border border-border/70 bg-surface p-1.5 text-left shadow-soft transition hover:-translate-y-px hover:shadow-lift focus-visible:outline-2 focus-visible:outline-ring',
        post.status === 'failed' && 'bg-danger-soft/60',
        post.status === 'draft' && 'border-dashed',
        dragging && 'rotate-1 shadow-lift ring-2 ring-primary',
      )}
      style={{ borderLeft: `3px solid ${colour}` }}
    >
      {!compact && thumb && <img src={thumb.url} alt="" className="size-9 shrink-0 rounded-md object-cover" draggable={false} />}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 text-[10.5px] font-semibold text-muted-foreground">
          <span className={cn('size-1.5 shrink-0 rounded-full', STATUS_DOT[post.status])} aria-hidden />
          <span className="sr-only">{STATUS_LABEL[post.status]}</span>
          {post.scheduled_at ? fmt.time(post.scheduled_at) : 'No time'}
          {post.recurrence !== 'none' && <Repeat className="size-3" aria-label={`Repeats ${post.recurrence}`} />}
          {post.status === 'failed' && <AlertTriangle className="size-3 text-danger" aria-label="Failed" />}
          <span className="ml-auto"><ChannelStack targets={targets} channelById={channelById} size={14} max={3} /></span>
        </span>
        <span className={cn('mt-0.5 block text-[11.5px] leading-snug text-foreground', compact ? 'truncate' : 'line-clamp-2')}>{post.body || 'Untitled post'}</span>
      </span>
    </button>
  )
}
