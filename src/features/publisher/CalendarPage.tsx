// Content calendar: month / week / list views with drag-and-drop rescheduling.

import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core'
import {
  addMonths, addWeeks, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, isToday, startOfDay, startOfMonth, startOfWeek,
} from 'date-fns'
import { enAU } from 'date-fns/locale'
import { AnimatePresence, motion } from 'framer-motion'
import { CalendarDays, CalendarRange, ChevronLeft, ChevronRight, FileEdit, GripVertical, List, Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import type { Post } from '@shared/types.ts'
import { EmptyState, ErrorState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/form-controls'
import { Tooltip } from '@/components/ui/overlays'
import { Card, Skeleton } from '@/components/ui/primitives'
import { cn, fmt } from '@/lib/utils'
import type { PostActions } from './actions'
import { FilterBar, applyFilters, usePostFilters } from './Filters'
import { RESCHEDULABLE, dayKey, moveToDay, type PublisherData } from './lib'
import { PostChip } from './parts'
import { PostList } from './PostList'

type View = 'month' | 'week' | 'list'
const VIEW_KEY = 'asc-publisher-view'

function initialView(): View {
  if (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches) return 'list'
  try {
    const v = localStorage.getItem(VIEW_KEY)
    if (v === 'month' || v === 'week' || v === 'list') return v
  } catch {
    /* ignore */
  }
  return 'month'
}

export function CalendarPage({ data, actions, openPost }: { data: PublisherData; actions: PostActions; openPost: (id: string) => void }) {
  const navigate = useNavigate()
  const filters = usePostFilters()
  const [view, setViewState] = useState<View>(initialView)
  const [cursor, setCursor] = useState(() => new Date())
  const [dragId, setDragId] = useState<string | null>(null)
  const [overrides, setOverrides] = useState<Record<string, string>>({})
  const setView = (v: View) => {
    setViewState(v)
    try {
      localStorage.setItem(VIEW_KEY, v)
    } catch {
      /* ignore */
    }
  }

  // Drop optimistic overrides once the server state catches up.
  useEffect(() => {
    setOverrides((o) => {
      const next = { ...o }
      let changed = false
      for (const [id, iso] of Object.entries(o)) {
        const p = data.posts.find((x) => x.id === id)
        if (!p || p.scheduled_at === iso) {
          delete next[id]
          changed = true
        }
      }
      return changed ? next : o
    })
  }, [data.posts])

  const posts = useMemo(() => {
    const withOverrides = data.posts.map((p) => (overrides[p.id] ? { ...p, scheduled_at: overrides[p.id] } : p))
    return applyFilters(withOverrides, data, filters)
  }, [data, overrides, filters])

  const byDay = useMemo(() => {
    const m = new Map<string, Post[]>()
    for (const p of posts) {
      if (!p.scheduled_at) continue
      const k = dayKey(p.scheduled_at)
      const arr = m.get(k) ?? []
      arr.push(p)
      m.set(k, arr)
    }
    for (const arr of m.values()) arr.sort((a, b) => a.scheduled_at!.localeCompare(b.scheduled_at!))
    return m
  }, [posts])
  const unscheduled = posts.filter((p) => !p.scheduled_at && p.status !== 'published')

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  )

  const onDragStart = (e: DragStartEvent) => setDragId(String(e.active.id))
  const onDragEnd = (e: DragEndEvent) => {
    setDragId(null)
    const post = posts.find((p) => p.id === e.active.id)
    const key = e.over?.id ? String(e.over.id) : null
    if (!post || !key) return
    if (!actions.canDraft) return void toast.error('Your role can’t reschedule posts')
    if (post.scheduled_at && dayKey(post.scheduled_at) === key) return
    const iso = moveToDay(post.scheduled_at, key)
    if (new Date(iso) < new Date()) {
      toast.error('You can’t schedule a post in the past', { description: 'Drop it on today (for a later time) or a future day.' })
      return
    }
    setOverrides((o) => ({ ...o, [post.id]: iso }))
    actions.reschedule(post, iso).then(() => toast.success(`Moved to ${fmt.date(iso, 'EEE d MMM, h:mm a')}`))
  }

  const range = useMemo(() => {
    if (view === 'week') {
      const s = startOfWeek(cursor, { weekStartsOn: 1 })
      return { start: s, end: endOfWeek(cursor, { weekStartsOn: 1 }) }
    }
    const s = startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 })
    return { start: s, end: endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 }) }
  }, [cursor, view])

  const title = view === 'week'
    ? `${format(range.start, 'd MMM', { locale: enAU })} – ${format(range.end, 'd MMM yyyy', { locale: enAU })}`
    : format(cursor, 'MMMM yyyy', { locale: enAU })
  const step = (dir: 1 | -1) => setCursor((c) => (view === 'week' ? addWeeks(c, dir) : addMonths(c, dir)))
  const newOn = (key: string) => navigate(`/publisher/compose?date=${key}`)
  const dragging = dragId ? posts.find((p) => p.id === dragId) : null

  if (data.error) return <ErrorState error={data.error} onRetry={data.refetch} />

  return (
    <div className="space-y-4">
      <FilterBar filters={filters} data={data} />
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon-sm" aria-label="Previous" onClick={() => step(-1)} disabled={view === 'list'}><ChevronLeft /></Button>
          <Button variant="outline" size="sm" onClick={() => setCursor(new Date())}>Today</Button>
          <Button variant="outline" size="icon-sm" aria-label="Next" onClick={() => step(1)} disabled={view === 'list'}><ChevronRight /></Button>
        </div>
        <h2 className="min-w-0 text-lg font-semibold tracking-tight">{view === 'list' ? 'Upcoming & recent' : title}</h2>
        <Segmented
          className="ml-auto"
          size="sm"
          value={view}
          onChange={setView}
          options={[
            { value: 'month', label: <span className="hidden sm:inline">Month</span>, icon: <CalendarDays /> },
            { value: 'week', label: <span className="hidden sm:inline">Week</span>, icon: <CalendarRange /> },
            { value: 'list', label: <span className="hidden sm:inline">List</span>, icon: <List /> },
          ]}
        />
      </div>

      {data.isLoading ? (
        <CalendarSkeleton />
      ) : view === 'list' ? (
        <PostList posts={posts} data={data} actions={actions} openPost={openPost} groupByDay />
      ) : (
        <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragId(null)}>
          <div className="flex flex-col gap-4 xl:flex-row">
            <div className="min-w-0 flex-1 overflow-x-auto">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={`${view}-${dayKey(range.start)}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
                  {view === 'month' ? (
                    <MonthGrid range={range} cursor={cursor} byDay={byDay} data={data} openPost={openPost} newOn={newOn} canDraft={actions.canDraft} />
                  ) : (
                    <WeekGrid range={range} byDay={byDay} data={data} openPost={openPost} newOn={newOn} canDraft={actions.canDraft} />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
            <UnscheduledTray posts={unscheduled} data={data} openPost={openPost} />
          </div>
          <DragOverlay dropAnimation={null}>
            {dragging && (
              <div className="w-48">
                <PostChip post={dragging} targets={data.targetsByPost.get(dragging.id) ?? []} channelById={data.channelById} dragging compact />
              </div>
            )}
          </DragOverlay>
        </DndContext>
      )}
      {!data.isLoading && view !== 'list' && posts.length === 0 && (
        <EmptyState compact icon={CalendarDays} title="No posts match these filters" description="Clear the filters or create a new post." action={<Button onClick={() => navigate('/publisher/compose')}><Plus /> New post</Button>} />
      )}
    </div>
  )
}

const WEEK_HEAD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function MonthGrid({ range, cursor, byDay, data, openPost, newOn, canDraft }: { range: { start: Date; end: Date }; cursor: Date; byDay: Map<string, Post[]>; data: PublisherData; openPost: (id: string) => void; newOn: (k: string) => void; canDraft: boolean }) {
  const days = eachDayOfInterval(range)
  return (
    <Card className="min-w-[720px] overflow-hidden">
      <div className="grid grid-cols-7 border-b border-border bg-muted/50">
        {WEEK_HEAD.map((d) => <div key={d} className="px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const k = dayKey(d)
          const list = byDay.get(k) ?? []
          return (
            <DayCell key={k} dayKey={k} date={d} muted={!isSameMonth(d, cursor)} className="min-h-[120px] border-b border-r border-border/70 [&:nth-child(7n)]:border-r-0" onNew={canDraft ? () => newOn(k) : undefined}>
              <div className="space-y-1">
                {list.slice(0, 3).map((p) => <DraggablePost key={p.id} post={p} data={data} openPost={openPost} compact />)}
                {list.length > 3 && <MoreButton posts={list.slice(3)} openPost={openPost} />}
              </div>
            </DayCell>
          )
        })}
      </div>
    </Card>
  )
}

function WeekGrid({ range, byDay, data, openPost, newOn, canDraft }: { range: { start: Date; end: Date }; byDay: Map<string, Post[]>; data: PublisherData; openPost: (id: string) => void; newOn: (k: string) => void; canDraft: boolean }) {
  const days = eachDayOfInterval(range)
  return (
    <Card className="min-w-[860px] overflow-hidden">
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const k = dayKey(d)
          const list = byDay.get(k) ?? []
          return (
            <DayCell key={k} dayKey={k} date={d} header="week" className="min-h-[520px] border-r border-border/70 last:border-r-0" onNew={canDraft ? () => newOn(k) : undefined}>
              <div className="space-y-1.5">
                {list.map((p) => <DraggablePost key={p.id} post={p} data={data} openPost={openPost} />)}
                {!list.length && <p className="pt-6 text-center text-[11px] text-muted-foreground">No posts</p>}
              </div>
            </DayCell>
          )
        })}
      </div>
    </Card>
  )
}

function DayCell({ dayKey: k, date, muted, header = 'month', className, onNew, children }: { dayKey: string; date: Date; muted?: boolean; header?: 'month' | 'week'; className?: string; onNew?: () => void; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: k })
  const today = isToday(date)
  const past = startOfDay(date) < startOfDay(new Date())
  return (
    <div ref={setNodeRef} className={cn('group/day relative p-1.5 transition-colors', muted && 'bg-muted/30', past && 'bg-muted/20', isOver && (past ? 'bg-danger-soft' : 'bg-primary-soft ring-2 ring-inset ring-primary'), className)}>
      <div className={cn('mb-1.5 flex items-center gap-1', header === 'week' && 'flex-col border-b border-border/70 pb-2')}>
        {header === 'week' && <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{format(date, 'EEE', { locale: enAU })}</span>}
        <span className={cn('flex size-6 items-center justify-center rounded-full text-xs font-semibold', today ? 'bg-primary text-dark' : muted ? 'text-muted-foreground/70' : 'text-foreground', header === 'week' && 'size-8 text-sm')}>
          {format(date, 'd')}
        </span>
        {today && header === 'month' && <span className="text-[10px] font-semibold uppercase tracking-wide text-[#a4460b] dark:text-secondary">Today</span>}
        {onNew && !past && (
          <Tooltip content={`New post on ${format(date, 'EEE d MMM', { locale: enAU })}`}>
            <button onClick={onNew} aria-label={`New post on ${format(date, 'd MMMM', { locale: enAU })}`} className={cn('flex size-6 items-center justify-center rounded-md text-muted-foreground opacity-0 transition hover:bg-muted hover:text-foreground focus-visible:opacity-100 group-hover/day:opacity-100', header === 'month' ? 'ml-auto' : 'absolute right-1.5 top-1.5')}>
              <Plus className="size-3.5" />
            </button>
          </Tooltip>
        )}
      </div>
      {today && <span className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-primary" aria-hidden />}
      {children}
    </div>
  )
}

function DraggablePost({ post, data, openPost, compact }: { post: Post; data: PublisherData; openPost: (id: string) => void; compact?: boolean }) {
  const canMove = RESCHEDULABLE.includes(post.status)
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: post.id, disabled: !canMove })
  const thumb = post.media_ids[0] ? data.mediaById.get(post.media_ids[0]) : undefined
  return (
    <motion.div layout="position" ref={setNodeRef} {...(canMove ? { ...attributes, ...listeners } : {})} className={cn('relative touch-manipulation', isDragging && 'opacity-30', canMove && 'cursor-grab active:cursor-grabbing')} aria-roledescription={canMove ? 'Draggable post' : undefined}>
      <PostChip post={post} targets={data.targetsByPost.get(post.id) ?? []} channelById={data.channelById} thumb={thumb} compact={compact} onClick={() => openPost(post.id)} />
    </motion.div>
  )
}

function MoreButton({ posts, openPost }: { posts: Post[]; openPost: (id: string) => void }) {
  return (
    <button onClick={() => openPost(posts[0].id)} className="w-full rounded-md px-1.5 py-0.5 text-left text-[11px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground">
      +{posts.length} more
    </button>
  )
}

function UnscheduledTray({ posts, data, openPost }: { posts: Post[]; data: PublisherData; openPost: (id: string) => void }) {
  return (
    <Card className="shrink-0 p-3 xl:w-64">
      <div className="mb-2 flex items-center gap-2">
        <FileEdit className="size-4 text-muted-foreground" />
        <h3 className="text-sm font-semibold">Unscheduled</h3>
        <span className="ml-auto rounded-full bg-muted px-1.5 text-[11px] font-semibold text-muted-foreground">{posts.length}</span>
      </div>
      <p className="mb-2.5 flex items-center gap-1 text-xs text-muted-foreground"><GripVertical className="size-3.5" /> Drag a draft onto a day to give it a time.</p>
      {posts.length ? (
        <div className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-1">
          {posts.slice(0, 8).map((p) => <DraggablePost key={p.id} post={p} data={data} openPost={openPost} />)}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-border p-3 text-center text-xs text-muted-foreground">Every post has a time. Nice work!</p>
      )}
    </Card>
  )
}

function CalendarSkeleton() {
  return (
    <Card className="overflow-hidden p-3">
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 35 }).map((_, i) => (
          <div key={i} className="space-y-1.5 rounded-lg p-1">
            <Skeleton className="h-4 w-6" />
            {i % 3 === 0 && <Skeleton className="h-9 w-full" />}
            {i % 5 === 1 && <Skeleton className="h-9 w-full" />}
          </div>
        ))}
      </div>
    </Card>
  )
}


