// Status filter chips + channel filter shared by the calendar and list views. State lives in the URL
// (?status=failed&channel=<id>) so other modules can deep-link.

import { motion } from 'framer-motion'
import { useSearchParams } from 'react-router-dom'
import type { Post, PostStatus } from '@shared/types.ts'
import { ChannelIcon } from '@/components/channel'
import { Select } from '@/components/ui/form-controls'
import { cn } from '@/lib/utils'
import { STATUS_DOT, STATUS_LABEL, STATUS_ORDER, isStatus, type PublisherData } from './lib'

export function usePostFilters() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('status')
  const status: PostStatus | null = isStatus(raw) ? raw : null
  const channel = params.get('channel')
  const q = params.get('q') ?? ''
  const update = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  return {
    status, channel, q,
    setStatus: (s: PostStatus | null) => update('status', s),
    setChannel: (c: string | null) => update('channel', c),
    setQ: (v: string) => update('q', v || null),
  }
}
export type PostFilters = ReturnType<typeof usePostFilters>

export function applyFilters(posts: Post[], data: PublisherData, f: Pick<PostFilters, 'status' | 'channel' | 'q'>) {
  const q = f.q.trim().toLowerCase()
  return posts.filter((p) => {
    if (f.status && p.status !== f.status) return false
    if (f.channel && !(data.targetsByPost.get(p.id) ?? []).some((t) => t.channel_id === f.channel)) return false
    if (q && !p.body.toLowerCase().includes(q)) return false
    return true
  })
}

export function FilterBar({ filters, data, className }: { filters: PostFilters; data: PublisherData; className?: string }) {
  const counts = new Map<PostStatus, number>()
  for (const p of data.posts) counts.set(p.status, (counts.get(p.status) ?? 0) + 1)
  const chips: (PostStatus | null)[] = [null, ...STATUS_ORDER]
  const channelOpts = [{ value: 'all', label: 'All channels' }, ...data.channels
    .filter((c) => data.targets.some((t) => t.channel_id === c.id))
    .map((c) => ({ value: c.id, label: <span className="inline-flex items-center gap-2"><ChannelIcon type={c.type} size={16} rounded="full" />{c.name}</span> }))]
  return (
    <div className={cn('flex flex-col gap-3 lg:flex-row lg:items-center', className)}>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:pb-0" role="group" aria-label="Filter by status">
        {chips.map((s) => {
          const active = filters.status === s
          const n = s ? counts.get(s) ?? 0 : data.posts.length
          return (
            <button
              key={s ?? 'all'}
              onClick={() => filters.setStatus(s)}
              aria-pressed={active}
              className={cn('relative inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium transition', active ? 'border-transparent text-dark' : 'border-border bg-surface text-muted-foreground hover:text-foreground')}
            >
              {active && <motion.span layoutId="status-chip" className="absolute inset-0 rounded-full bg-primary" transition={{ type: 'spring', bounce: 0.15, duration: 0.35 }} />}
              <span className="relative inline-flex items-center gap-1.5">
                {s && <span className={cn('size-1.5 rounded-full', active ? 'bg-dark' : STATUS_DOT[s])} />}
                {s ? STATUS_LABEL[s] : 'All'}
                <span className={cn('rounded-full px-1.5 text-[11px] font-semibold', active ? 'bg-dark/10' : 'bg-muted')}>{n}</span>
              </span>
            </button>
          )
        })}
      </div>
      <Select
        aria-label="Filter by channel"
        className="lg:ml-auto lg:w-56"
        value={filters.channel ?? 'all'}
        onValueChange={(v) => filters.setChannel(v === 'all' ? null : v)}
        options={channelOpts}
      />
    </div>
  )
}
