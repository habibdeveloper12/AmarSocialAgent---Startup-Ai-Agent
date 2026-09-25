// Filter bar for the comments feed: search, channel, post, reply status and sentiment chips (with counts).

import { Search, X } from 'lucide-react'
import type * as React from 'react'
import { CHANNELS, type ChannelType } from '@shared/channels.ts'
import type { Sentiment } from '@shared/types.ts'
import { ChannelIcon } from '@/components/channel'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/form-controls'
import { Input } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import { SENTIMENTS, STATUS_FILTERS, type FeedFilters, type StatusFilter } from './lib'

export interface FacetCounts {
  channel: Map<ChannelType, number>
  post: { key: string; title: string; count: number }[]
  status: Record<StatusFilter, number>
  sentiment: Record<Sentiment | 'all', number>
}

export function FilterBar({
  filters, search, onSearch, onChange, counts, channels,
}: {
  filters: FeedFilters
  search: string
  onSearch: (v: string) => void
  onChange: (patch: Partial<FeedFilters>) => void
  counts: FacetCounts
  channels: ChannelType[]
}) {
  const active = filters.channel !== 'all' || filters.postId !== 'all' || filters.sentiment !== 'all' || filters.status !== 'all' || !!search
  const channelTotal = [...counts.channel.values()].reduce((a, b) => a + b, 0)
  const postTotal = counts.post.reduce((a, b) => a + b.count, 0)

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_180px] xl:grid-cols-[minmax(0,1fr)_170px_220px]">
        <div className="relative sm:col-span-2 xl:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Search comments, names or posts" className="pl-9 pr-8" aria-label="Search comments" />
          {search && (
            <button aria-label="Clear search" onClick={() => onSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground">
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <Select
          aria-label="Filter by channel"
          value={filters.channel}
          onValueChange={(v) => onChange({ channel: v as FeedFilters['channel'] })}
          options={[
            { value: 'all', label: `All channels (${channelTotal})` },
            ...channels.map((t) => ({
              value: t,
              label: (
                <span className="inline-flex items-center gap-2">
                  <ChannelIcon type={t} size={16} rounded="full" />
                  {CHANNELS[t].shortLabel} ({counts.channel.get(t) ?? 0})
                </span>
              ),
            })),
          ]}
        />
        <Select
          aria-label="Filter by post"
          value={filters.postId}
          onValueChange={(v) => onChange({ postId: v })}
          options={[
            { value: 'all', label: `All posts (${postTotal})` },
            ...counts.post.map((p) => ({ value: p.key, label: <span className="block max-w-65 truncate">{p.title} ({p.count})</span> })),
          ]}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1 pb-0.5" role="radiogroup" aria-label="Reply status">
          {STATUS_FILTERS.map((s) => (
            <Chip key={s.value} on={filters.status === s.value} onClick={() => onChange({ status: s.value })} role="radio">
              {s.label} <Count n={counts.status[s.value]} on={filters.status === s.value} />
            </Chip>
          ))}
        </div>
        <span className="hidden h-5 w-px bg-border sm:block" aria-hidden />
        <div className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1 pb-0.5" role="group" aria-label="Sentiment">
          {SENTIMENTS.map((s) => {
            const Icon = s.icon
            const on = filters.sentiment === s.value
            return (
              <Chip key={s.value} on={on} aria-pressed={on} onClick={() => onChange({ sentiment: on ? 'all' : s.value })}>
                <Icon className="size-3.5" aria-hidden /> {s.label} <Count n={counts.sentiment[s.value]} on={on} />
              </Chip>
            )
          })}
        </div>
        {active && (
          <Button variant="link" size="sm" className="ml-auto text-xs" onClick={() => { onSearch(''); onChange({ channel: 'all', postId: 'all', sentiment: 'all', status: 'all' }) }}>
            Clear filters
          </Button>
        )}
      </div>
    </div>
  )
}

function Chip({ on, className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { on: boolean }) {
  return (
    <button
      type="button"
      aria-checked={p.role === 'radio' ? on : undefined}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-[13px] font-medium transition focus-visible:outline-2 focus-visible:outline-ring',
        on ? 'border-primary bg-primary-soft text-foreground' : 'border-border bg-surface text-muted-foreground hover:text-foreground',
        className,
      )}
      {...p}
    />
  )
}

function Count({ n, on }: { n: number; on: boolean }) {
  return <span className={cn('rounded-full px-1.5 text-[11px] font-semibold tabular-nums', on ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>{n}</span>
}
