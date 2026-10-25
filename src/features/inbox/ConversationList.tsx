// Left panel: filters, search and the infinite conversation list.

import { AnimatePresence, motion } from 'framer-motion'
import { Bot, Filter, Flag, Hand, Inbox, Loader2, MessageSquarePlus, Search, Tag as TagIcon, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { f } from '@shared/db.ts'
import { CHANNELS, channelSupports, type ChannelType } from '@shared/channels.ts'
import type { Contact, Conversation } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { ChannelBadge, ChannelIcon } from '@/components/channel'
import { EmptyState, ErrorState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Avatar, Checkbox } from '@/components/ui/form-controls'
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from '@/components/ui/overlays'
import { Input, Skeleton } from '@/components/ui/primitives'
import { useInfiniteList, useInvoke, useList, useMemberLookup } from '@/data/hooks'
import { DEMO_TOOLS } from '@/data/backend'
import { NewEmailButton } from './NewEmailDialog'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt } from '@/lib/utils'
import { matchesView, VIEWS, viewFilters, type InboxView } from './lib'

export function ConversationList({ selectedId, onSelect }: { selectedId: string | null; onSelect: (id: string) => void }) {
  const { user, can } = useWorkspace()
  const me = user?.id ?? null
  const [view, setView] = useState<InboxView>('all')
  const [channels, setChannels] = useState<ChannelType[]>([])
  const [tag, setTag] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')

  useEffect(() => {
    const t = setTimeout(() => setTerm(search.trim().toLowerCase()), 200)
    return () => clearTimeout(t)
  }, [search])

  const allQ = useList('conversations')
  const contactsQ = useList('contacts')
  const tagsQ = useList('tags', { order: [{ column: 'name' }] })
  const channelRowsQ = useList('channels')
  const navigate = useNavigate()
  const simulateQ = useInvoke<{ conversation: Conversation; contact: Contact }>('simulate', { invalidate: ['conversations', 'messages', 'contacts'] })
  const simulate = {
    isPending: simulateQ.isPending,
    mutate: (body: { kind: 'message' }) => {
      const replayFrom = new Date(Date.now() - 1000).toISOString()
      simulateQ.mutate(body, {
        onSuccess: (r) => {
          const open = () => navigate(`/inbox/${r.conversation.id}`, { state: { replayFrom } })
          if (!selectedId) open()
          else toast.success(`New message from ${r.contact.name}`, { description: r.conversation.last_message_preview, action: { label: 'Open', onClick: open } })
        },
      })
    },
  }

  const contactById = useMemo(() => new Map((contactsQ.data ?? []).map((c) => [c.id, c])), [contactsQ.data])

  // Base filtering (channel, tag, search) shared by counts and the list.
  const base = useMemo(() => {
    return (allQ.data ?? []).filter((c) => {
      if (channels.length && !channels.includes(c.channel_type)) return false
      if (tag && !c.tags.includes(tag)) return false
      if (term) {
        const name = contactById.get(c.contact_id)?.name.toLowerCase() ?? ''
        if (!name.includes(term) && !c.last_message_preview.toLowerCase().includes(term) && !(c.subject ?? '').toLowerCase().includes(term)) return false
      }
      return true
    })
  }, [allQ.data, channels, tag, term, contactById])

  const counts = useMemo(() => Object.fromEntries(VIEWS.map((v) => [v.value, base.filter((c) => matchesView(c, v.value, me)).length])) as Record<InboxView, number>, [base, me])

  const spec = useMemo(() => {
    const filters = [...viewFilters(view, me)]
    if (channels.length) filters.push(f.in('channel_type', channels))
    if (tag) filters.push(f.contains('tags', [tag]))
    // Contact names live in another table: resolve matching ids client-side, then filter by id.
    if (term) filters.push(f.in('id', base.map((c) => c.id)))
    return { filters, order: [{ column: 'last_message_at', ascending: false }] }
  }, [view, me, channels, tag, term, base])

  const listQ = useInfiniteList('conversations', spec, 25)
  const rows = useMemo(() => {
    const seen = new Set<string>()
    return (listQ.data?.pages ?? []).flatMap((p) => p.rows).filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
  }, [listQ.data])

  const scrollRef = useRef<HTMLDivElement>(null)
  const sentinel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && listQ.hasNextPage && !listQ.isFetchingNextPage) listQ.fetchNextPage()
      },
      { root: scrollRef.current, rootMargin: '200px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [listQ])

  const dmChannelTypes = useMemo(() => {
    const set = new Set((channelRowsQ.data ?? []).map((c) => c.type).filter((t) => channelSupports(t, 'can_read_dms')))
    for (const c of allQ.data ?? []) set.add(c.channel_type)
    return [...set]
  }, [channelRowsQ.data, allQ.data])

  const activeFilters = channels.length + (tag ? 1 : 0)

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      <div className="space-y-3 border-b border-border/70 px-4 pb-3 pt-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-bold tracking-tight">Inbox</h1>
          <NewEmailButton />
          {DEMO_TOOLS && <Tooltip content={can('simulate.run') ? 'Simulate a customer message arriving on a random channel' : permissionHint('simulate.run')}>
            <span>
              <Button size="sm" variant="soft" loading={simulate.isPending} disabled={!can('simulate.run')} onClick={() => simulate.mutate({ kind: 'message' })}>
                <MessageSquarePlus /> Simulate inbound
              </Button>
            </span>
          </Tooltip>}
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or message" className="h-9 pl-9 pr-8" aria-label="Search conversations" />
            {search && (
              <button aria-label="Clear search" onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground">
                <X className="size-3.5" />
              </button>
            )}
          </div>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="icon" className="relative size-9" aria-label="Filter by channel and tag">
                <Filter />
                {activeFilters > 0 && <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-dark">{activeFilters}</span>}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 space-y-3">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Channels</span>
                  {channels.length > 0 && <button className="text-xs font-medium text-[#2b6cb0] dark:text-accent" onClick={() => setChannels([])}>Clear</button>}
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {dmChannelTypes.map((t) => (
                    <label key={t} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted">
                      <Checkbox checked={channels.includes(t)} onCheckedChange={(v) => setChannels((cur) => (v ? [...cur, t] : cur.filter((x) => x !== t)))} />
                      <ChannelIcon type={t} size={18} />
                      <span className="truncate">{CHANNELS[t].shortLabel}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Tag</span>
                  {tag && <button className="text-xs font-medium text-[#2b6cb0] dark:text-accent" onClick={() => setTag(null)}>Clear</button>}
                </div>
                <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                  {(tagsQ.data ?? []).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setTag(tag === t.name ? null : t.name)}
                      className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition', tag === t.name ? 'border-primary bg-primary-soft' : 'border-border hover:bg-muted')}
                    >
                      <span className="size-2 rounded-full" style={{ background: t.colour }} />
                      {t.name}
                    </button>
                  ))}
                </div>
              </div>
            </PopoverContent>
          </Popover>
        </div>
        {/* Channel quick filter row */}
        <div className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-0.5" role="group" aria-label="Channel filter">
          {dmChannelTypes.map((t) => {
            const on = channels.includes(t)
            return (
              <Tooltip key={t} content={CHANNELS[t].shortLabel}>
                <button
                  aria-pressed={on}
                  aria-label={`Filter ${CHANNELS[t].shortLabel}`}
                  onClick={() => setChannels((cur) => (on ? cur.filter((x) => x !== t) : [...cur, t]))}
                  className={cn('shrink-0 rounded-full p-0.5 ring-2 transition', on ? 'ring-primary' : 'ring-transparent opacity-70 hover:opacity-100', channels.length && !on && 'opacity-40 grayscale')}
                >
                  <ChannelIcon type={t} size={22} rounded="full" />
                </button>
              </Tooltip>
            )
          })}
          {tag && (
            <span className="ml-1 inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-xs font-medium">
              <TagIcon className="size-3" /> {tag}
              <button aria-label="Remove tag filter" onClick={() => setTag(null)}><X className="size-3" /></button>
            </span>
          )}
        </div>
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1" role="tablist" aria-label="Conversation views">
          {VIEWS.map((v) => (
            <button
              key={v.value}
              role="tab"
              aria-selected={view === v.value}
              onClick={() => setView(v.value)}
              className={cn(
                'relative inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-[13px] font-medium transition-colors',
                view === v.value ? 'text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {view === v.value && <motion.span layoutId="inbox-view" className="absolute inset-0 rounded-lg bg-muted" transition={{ type: 'spring', bounce: 0.15, duration: 0.35 }} />}
              <span className="relative">{v.label}</span>
              <span className={cn('relative rounded-full px-1.5 text-[11px] font-semibold tabular-nums', view === v.value ? 'bg-primary text-dark' : 'bg-muted text-muted-foreground', v.value === 'needs_human' && counts[v.value] > 0 && view !== v.value && 'bg-danger-soft text-[#a3271e] dark:text-[#ff9b92]')}>
                {allQ.isLoading ? '·' : counts[v.value]}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        {listQ.isError ? (
          <div className="p-4"><ErrorState error={listQ.error} onRetry={() => listQ.refetch()} /></div>
        ) : listQ.isLoading || contactsQ.isLoading ? (
          <ListRowsSkeleton />
        ) : rows.length === 0 ? (
          <EmptyState
            compact
            icon={Inbox}
            title={term || activeFilters ? 'No matching conversations' : view === 'needs_human' ? 'Nobody is waiting on a human' : 'All caught up'}
            description={term || activeFilters ? 'Try a different search or clear your filters.' : 'New messages from every connected channel land here.'}
            action={
              term || activeFilters ? (
                <Button size="sm" variant="outline" onClick={() => { setSearch(''); setChannels([]); setTag(null) }}>Clear filters</Button>
              ) : !DEMO_TOOLS ? (
                <Button size="sm" variant="outline" onClick={() => navigate('/channels')}>Connect a channel</Button>
              ) : (
                <Button size="sm" disabled={!can('simulate.run')} onClick={() => simulate.mutate({ kind: 'message' })}><MessageSquarePlus /> Simulate a message</Button>
              )
            }
          />
        ) : (
          <ul className="divide-y divide-border/50">
            <AnimatePresence initial={false}>
              {rows.map((c) => (
                <motion.li key={c.id} layout="position" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
                  <ConversationRow conv={c} contact={contactById.get(c.contact_id)} active={c.id === selectedId} onClick={() => onSelect(c.id)} me={me} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
        <div ref={sentinel} className="h-1" />
        {listQ.isFetchingNextPage && (
          <div className="flex items-center justify-center gap-2 py-3 text-xs text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> Loading more</div>
        )}
        {!listQ.hasNextPage && rows.length > 12 && <p className="py-4 text-center text-xs text-muted-foreground">That’s everything</p>}
      </div>
    </div>
  )
}

function ConversationRow({ conv, contact, active, onClick, me }: { conv: Conversation; contact: Contact | undefined; active: boolean; onClick: () => void; me: string | null }) {
  const lookup = useMemberLookup()
  const assignee = lookup(conv.assignee_id)
  const unread = conv.unread_count > 0 && conv.status !== 'closed'
  const name = contact?.name ?? 'Unknown contact'
  return (
    <button
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'relative flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none',
        active && 'bg-primary-soft hover:bg-primary-soft',
      )}
    >
      {active && <motion.span layoutId="inbox-active" className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-primary" />}
      <span className="relative mt-0.5 shrink-0">
        <Avatar name={name} src={contact?.avatar_url} size={40} />
        <span className="absolute -bottom-0.5 -right-0.5"><ChannelBadge type={conv.channel_type} size={17} /></span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className={cn('min-w-0 flex-1 truncate text-sm', unread ? 'font-bold' : 'font-medium')}>{name}</span>
          <span className={cn('shrink-0 text-[11px] tabular-nums', unread ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{fmt.short(conv.last_message_at)}</span>
        </span>
        <span className="mt-0.5 flex items-center gap-2">
          <span className={cn('min-w-0 flex-1 truncate text-[13px]', unread ? 'text-foreground' : 'text-muted-foreground')}>{conv.last_message_preview || 'No messages yet'}</span>
          {unread && <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-dark">{conv.unread_count}</span>}
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {conv.needs_human && conv.status !== 'closed' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-danger-soft px-1.5 py-px text-[10px] font-semibold text-[#a3271e] dark:text-[#ff9b92]"><Hand className="size-3" /> Needs human</span>
          )}
          {conv.handled_by === 'bot' && conv.status !== 'closed' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-1.5 py-px text-[10px] font-semibold text-[#245e93] dark:text-accent"><Bot className="size-3" /> AI</span>
          )}
          {(conv.priority === 'high' || conv.priority === 'urgent') && (
            <span className={cn('inline-flex items-center gap-1 text-[10px] font-semibold', conv.priority === 'urgent' ? 'text-danger' : 'text-[#a4460b] dark:text-secondary')}><Flag className="size-3" fill="currentColor" /> {conv.priority === 'urgent' ? 'Urgent' : 'High'}</span>
          )}
          {conv.status === 'snoozed' && <span className="rounded-full bg-warning-soft px-1.5 py-px text-[10px] font-semibold text-[#7a5500] dark:text-[#f5cf6e]">Snoozed</span>}
          {conv.tags.slice(0, 2).map((t) => <span key={t} className="rounded-full bg-muted px-1.5 py-px text-[10px] font-medium text-muted-foreground">{t}</span>)}
          {assignee && (
            <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-muted-foreground" title={`Assigned to ${assignee.full_name}`}>
              <Avatar name={assignee.full_name} size={16} />
              {conv.assignee_id === me ? 'You' : assignee.full_name.split(' ')[0]}
            </span>
          )}
        </span>
      </span>
    </button>
  )
}

function ListRowsSkeleton() {
  return (
    <div className="space-y-1 p-2">
      {Array.from({ length: 9 }).map((_, i) => (
        <div key={i} className="flex gap-3 rounded-xl px-2 py-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <div className="flex justify-between"><Skeleton className="h-3.5 w-1/3" /><Skeleton className="h-3 w-10" /></div>
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
        </div>
      ))}
    </div>
  )
}
