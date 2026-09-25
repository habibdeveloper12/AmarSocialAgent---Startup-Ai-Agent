import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCorners, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { motion } from 'framer-motion'
import { CalendarClock, GripVertical, KanbanSquare, Plus, Scale, TrendingUp, Wallet } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { f } from '@shared/db.ts'
import type { Contact, Deal, PipelineStage } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { EmptyState, KpiCard, PageHeader } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Avatar, Select } from '@/components/ui/form-controls'
import { Tooltip } from '@/components/ui/overlays'
import { Card, Skeleton } from '@/components/ui/primitives'
import { useList, useMemberLookup } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt, sum } from '@/lib/utils'
import { ContactsNav } from './ContactsNav'
import { DealDialog } from './DealDialog'
import { useBulk, useContacts } from './lib'

type Columns = Record<string, string[]>

export function Pipeline() {
  const { can } = useWorkspace()
  const pipelines = useList('pipelines', { order: [{ column: 'created_at' }] })
  const [pipelineId, setPipelineId] = useState<string>()
  const pipeline = pipelines.data?.find((p) => p.id === pipelineId) ?? pipelines.data?.[0]
  const dealsQ = useList('deals', { filters: [f.eq('pipeline_id', pipeline?.id ?? '')], order: [{ column: 'position' }] }, { enabled: !!pipeline })
  const contactsQ = useContacts()
  const { run } = useBulk()
  const canEdit = can('contacts.edit')

  const [columns, setColumns] = useState<Columns>({})
  const [activeId, setActiveId] = useState<string | null>(null)
  const [dragOrigin, setDragOrigin] = useState<Columns | null>(null)
  const [dialog, setDialog] = useState<{ stageId?: string } | null>(null)

  const deals = useMemo(() => dealsQ.data ?? [], [dealsQ.data])
  const dealById = useMemo(() => new Map(deals.map((d) => [d.id, d])), [deals])
  const contactById = useMemo(() => new Map((contactsQ.data ?? []).map((c) => [c.id, c])), [contactsQ.data])

  // Rebuild local columns from the server whenever deals change (but never mid-drag).
  useEffect(() => {
    if (!pipeline || activeId) return
    const next: Columns = {}
    for (const s of pipeline.stages) next[s.id] = deals.filter((d) => d.stage_id === s.id).sort((a, b) => a.position - b.position).map((d) => d.id)
    setColumns(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deals, pipeline?.id])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const findContainer = (id: string) => (id in columns ? id : Object.keys(columns).find((k) => columns[k].includes(id)))

  const onDragStart = (e: DragStartEvent) => {
    setActiveId(String(e.active.id))
    setDragOrigin(columns)
  }

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return
    const from = findContainer(String(active.id))
    const to = findContainer(String(over.id))
    if (!from || !to || from === to) return
    setColumns((cols) => {
      const fromItems = cols[from].filter((x) => x !== active.id)
      const toItems = [...cols[to]]
      const overIndex = toItems.indexOf(String(over.id))
      toItems.splice(overIndex >= 0 ? overIndex : toItems.length, 0, String(active.id))
      return { ...cols, [from]: fromItems, [to]: toItems }
    })
  }

  const onDragEnd = async ({ active, over }: DragEndEvent) => {
    const id = String(active.id)
    let next = columns
    const container = findContainer(id)
    if (over && container) {
      const overContainer = findContainer(String(over.id))
      if (overContainer === container) {
        const items = columns[container]
        const oldIndex = items.indexOf(id)
        const newIndex = over.id in columns ? items.length - 1 : items.indexOf(String(over.id))
        if (oldIndex !== newIndex && newIndex >= 0) next = { ...columns, [container]: arrayMove(items, oldIndex, newIndex) }
      }
    }
    setColumns(next)
    setActiveId(null)
    setDragOrigin(null)
    if (!canEdit) return
    // Persist stage + position for every deal whose placement changed.
    const changes: { id: string; patch: Partial<Deal> }[] = []
    for (const [stageId, ids] of Object.entries(next)) {
      ids.forEach((dealId, position) => {
        const d = dealById.get(dealId)
        if (d && (d.stage_id !== stageId || d.position !== position)) changes.push({ id: dealId, patch: { stage_id: stageId, position } })
      })
    }
    if (!changes.length) return
    const moved = dealById.get(id)
    const newStage = pipeline?.stages.find((s) => next[s.id]?.includes(id))
    await run('Move', ['deals'], (db) => Promise.all(changes.map((c) => db.update('deals', c.id, c.patch))), moved && newStage && moved.stage_id !== newStage.id ? `Moved to ${newStage.name}` : undefined)
  }

  const onDragCancel = () => {
    if (dragOrigin) setColumns(dragOrigin)
    setActiveId(null)
    setDragOrigin(null)
  }

  const total = sum(deals, (d) => d.value)
  const weighted = sum(deals, (d) => d.value * (pipeline?.stages.find((s) => s.id === d.stage_id)?.probability ?? 0))
  const closingSoon = deals.filter((d) => d.expected_close && new Date(d.expected_close).getTime() - Date.now() < 30 * 864e5 && new Date(d.expected_close).getTime() >= Date.now() - 864e5).length
  const loading = pipelines.isLoading || (!!pipeline && dealsQ.isLoading)
  const activeDeal = activeId ? dealById.get(activeId) : undefined

  return (
    <>
      <PageHeader
        title="Lead pipeline"
        description="Drag deals between stages as they progress. Weighted value uses each stage’s win probability."
        actions={
          <>
            {(pipelines.data?.length ?? 0) > 1 && (
              <Select aria-label="Pipeline" triggerClassName="w-52" value={pipeline?.id} onValueChange={setPipelineId} options={pipelines.data!.map((p) => ({ value: p.id, label: p.name }))} />
            )}
            <Tooltip content={canEdit ? undefined : permissionHint('contacts.edit')}>
              <span><Button onClick={() => setDialog({})} disabled={!canEdit || !pipeline}><Plus /> Add deal</Button></span>
            </Tooltip>
          </>
        }
      />
      <ContactsNav />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Pipeline value" value={fmt.currency(total)} icon={Wallet} loading={loading} hint={`${deals.length} open deals`} />
        <KpiCard label="Weighted value" value={fmt.currency(weighted)} icon={Scale} loading={loading} hint="Value × stage probability" />
        <KpiCard label="Average deal" value={fmt.currency(deals.length ? total / deals.length : 0)} icon={TrendingUp} loading={loading} hint="Across all stages" />
        <KpiCard label="Closing in 30 days" value={closingSoon} icon={CalendarClock} loading={loading} hint="By expected close date" />
      </div>

      {loading ? (
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="w-[290px] shrink-0 space-y-3 rounded-xl bg-muted/60 p-3">
              <Skeleton className="h-5 w-32" />
              {Array.from({ length: 3 }).map((_, j) => <Skeleton key={j} className="h-28 w-full" />)}
            </div>
          ))}
        </div>
      ) : !pipeline ? (
        <Card><EmptyState icon={KanbanSquare} title="No pipeline yet" description="Pipelines are created with your workspace. Ask an admin to set one up." /></Card>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={onDragCancel}>
          <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
            {pipeline.stages.map((stage, i) => (
              <StageColumn
                key={stage.id}
                index={i}
                stage={stage}
                ids={columns[stage.id] ?? []}
                dealById={dealById}
                contactById={contactById}
                canEdit={canEdit}
                onAdd={() => setDialog({ stageId: stage.id })}
              />
            ))}
          </div>
          <DragOverlay dropAnimation={{ duration: 180 }}>
            {activeDeal ? <DealCard deal={activeDeal} contact={contactById.get(activeDeal.contact_id)} overlay /> : null}
          </DragOverlay>
        </DndContext>
      )}
      {!deals.length && !loading && pipeline && (
        <p className="mt-2 text-center text-sm text-muted-foreground">No deals yet — add your first one to start forecasting.</p>
      )}

      <DealDialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)} pipeline={pipeline} contacts={contactsQ.data ?? []} stageId={dialog?.stageId} />
    </>
  )
}

function StageColumn({
  stage, ids, dealById, contactById, canEdit, onAdd, index,
}: { stage: PipelineStage; ids: string[]; dealById: Map<string, Deal>; contactById: Map<string, Contact>; canEdit: boolean; onAdd: () => void; index: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id })
  const stageDeals = ids.map((id) => dealById.get(id)).filter(Boolean) as Deal[]
  const total = sum(stageDeals, (d) => d.value)
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className={cn('flex w-[290px] shrink-0 flex-col rounded-xl border border-border/60 bg-muted/50 transition-colors', isOver && 'border-primary/60 bg-primary-soft/50')}
      aria-label={`${stage.name} stage`}
    >
      <header className="border-b border-border/60 px-3 pb-2.5 pt-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: stage.colour }} />
            <h3 className="truncate text-sm font-semibold">{stage.name}</h3>
            <span className="rounded-full bg-surface px-1.5 text-[11px] font-semibold text-muted-foreground">{stageDeals.length}</span>
          </div>
          <Button size="icon-sm" variant="ghost" aria-label={`Add deal to ${stage.name}`} onClick={onAdd} disabled={!canEdit}><Plus /></Button>
        </div>
        <div className="mt-1.5 flex items-center justify-between text-xs">
          <span className="font-semibold tabular-nums">{fmt.currency(total)}</span>
          <Tooltip content={`${Math.round(stage.probability * 100)}% win probability`}>
            <span className="text-muted-foreground tabular-nums">Weighted {fmt.currency(total * stage.probability)}</span>
          </Tooltip>
        </div>
      </header>
      <SortableContext id={stage.id} items={ids} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className="flex min-h-[140px] flex-1 flex-col gap-2 p-2">
          {stageDeals.map((d) => (
            <SortableDeal key={d.id} deal={d} contact={contactById.get(d.contact_id)} disabled={!canEdit} />
          ))}
          {!stageDeals.length && (
            <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
              Drop a deal here
            </div>
          )}
        </div>
      </SortableContext>
    </motion.section>
  )
}

function SortableDeal({ deal, contact, disabled }: { deal: Deal; contact: Contact | undefined; disabled: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: deal.id, disabled })
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn(isDragging && 'opacity-40')} {...attributes} {...listeners}>
      <DealCard deal={deal} contact={contact} draggable={!disabled} />
    </div>
  )
}

function DealCard({ deal, contact, overlay, draggable }: { deal: Deal; contact: Contact | undefined; overlay?: boolean; draggable?: boolean }) {
  const navigate = useNavigate()
  const lookup = useMemberLookup()
  const owner = lookup(deal.owner_id)
  const overdue = deal.expected_close && new Date(deal.expected_close).getTime() < Date.now() - 864e5
  return (
    <div
      onClick={() => contact && navigate(`/contacts/${contact.id}`)}
      className={cn(
        'group cursor-pointer rounded-lg border border-border/70 bg-surface p-3 shadow-soft transition hover:border-muted-foreground/40',
        draggable && 'cursor-grab active:cursor-grabbing',
        overlay && 'rotate-[1.5deg] cursor-grabbing shadow-lift ring-2 ring-primary/50',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold leading-snug">{deal.title}</p>
        {draggable && <GripVertical className="mt-0.5 size-4 shrink-0 text-muted-foreground opacity-0 transition group-hover:opacity-100" />}
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
        <Avatar name={contact?.name ?? '?'} size={20} />
        <span className="truncate">{contact?.name ?? 'Unknown contact'}</span>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-sm font-bold tabular-nums">{fmt.currency(deal.value)}</span>
        <div className="flex items-center gap-2">
          {deal.expected_close && (
            <span className={cn('inline-flex items-center gap-1 text-[11px] font-medium', overdue ? 'text-danger' : 'text-muted-foreground')}>
              <CalendarClock className="size-3" />
              {overdue ? 'Overdue · ' : ''}{fmt.date(deal.expected_close, 'd MMM')}
            </span>
          )}
          {owner && (
            <Tooltip content={`Owner: ${owner.full_name}`}>
              <span><Avatar name={owner.full_name} size={22} /></span>
            </Tooltip>
          )}
        </div>
      </div>
    </div>
  )
}
