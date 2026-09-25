import {
  flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type ColumnDef, type RowSelectionState, type SortingState,
} from '@tanstack/react-table'
import { AnimatePresence, motion } from 'framer-motion'
import Papa from 'papaparse'
import {
  ArrowDown, ArrowUp, ArrowUpDown, BookmarkPlus, ChevronLeft, ChevronRight, Download, Filter, Flame, Sparkles, Tag as TagIcon,
  Trash2, Upload, UserPlus, UserRound, Users, UserX, X, Crown, CircleDot, Search,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CHANNELS, type ChannelType } from '@shared/channels.ts'
import type { Contact, LeadStatus } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { ChannelIcon } from '@/components/channel'
import { EmptyState, ErrorState, PageHeader, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Avatar, Checkbox, Select } from '@/components/ui/form-controls'
import {
  Dialog, DialogContent, DialogFooter, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuTrigger, Popover, PopoverContent, PopoverTrigger, Tooltip,
} from '@/components/ui/overlays'
import { Card, Input, Skeleton } from '@/components/ui/primitives'
import { useList, useMemberLookup } from '@/data/hooks'
import { cn, downloadFile, fmt } from '@/lib/utils'
import { permissionHint } from '@/lib/permissions'
import { ContactsNav } from './ContactsNav'
import { ImportDialog } from './ImportDialog'
import { LEAD_STATUSES, scoreTone, sourceLabel, useBulk, useChannelMap, useContacts } from './lib'
import { NewContactDialog } from './NewContactDialog'

interface Filters {
  q: string
  status: string
  tag: string
  owner: string
  source: string
  channel: string
}
const EMPTY: Filters = { q: '', status: 'all', tag: 'all', owner: 'all', source: 'all', channel: 'all' }

const BUILT_IN: { id: string; label: string; icon: typeof Flame; test: (c: Contact) => boolean }[] = [
  { id: 'hot', label: 'Hot leads', icon: Flame, test: (c) => c.lead_score >= 70 },
  { id: 'new', label: 'New this week', icon: Sparkles, test: (c) => Date.now() - new Date(c.created_at).getTime() < 7 * 864e5 },
  { id: 'customers', label: 'Customers', icon: Crown, test: (c) => c.lead_status === 'customer' },
  { id: 'unassigned', label: 'Unassigned', icon: UserX, test: (c) => !c.owner_id },
]

interface SavedSegment {
  id: string
  name: string
  filters: Filters
}

function useSavedSegments(workspaceId: string) {
  const key = `asc-contact-segments-${workspaceId}`
  const [segments, setSegments] = useState<SavedSegment[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '[]')
    } catch {
      return []
    }
  })
  const persist = (next: SavedSegment[]) => {
    setSegments(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      /* storage unavailable */
    }
  }
  return { segments, persist }
}

export function ContactsList() {
  const { can, members, workspaceId } = useWorkspace()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const contactsQ = useContacts()
  const tagsQ = useList('tags', { order: [{ column: 'name' }] })
  const { map: channelMap } = useChannelMap()
  const lookup = useMemberLookup()
  const { run } = useBulk()

  const [filters, setFilters] = useState<Filters>(EMPTY)
  const [segment, setSegment] = useState('all')
  const [sorting, setSorting] = useState<SortingState>([])
  const [selection, setSelection] = useState<RowSelectionState>({})
  const [importOpen, setImportOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [segName, setSegName] = useState('')
  const [segOpen, setSegOpen] = useState(false)
  const { segments, persist } = useSavedSegments(workspaceId)

  const newOpen = params.get('new') === '1'
  const setNewOpen = (open: boolean) => {
    const p = new URLSearchParams(params)
    if (open) p.set('new', '1')
    else p.delete('new')
    setParams(p, { replace: true })
  }

  const tagColour = useMemo(() => new Map((tagsQ.data ?? []).map((t) => [t.name, t.colour])), [tagsQ.data])
  const all = useMemo(() => contactsQ.data ?? [], [contactsQ.data])

  const rows = useMemo(() => {
    const builtIn = BUILT_IN.find((b) => b.id === segment)
    const q = filters.q.trim().toLowerCase()
    return all.filter((c) => {
      if (builtIn && !builtIn.test(c)) return false
      if (q && ![c.name, c.email, c.phone, c.company, c.city].some((v) => v?.toLowerCase().includes(q))) return false
      if (filters.status !== 'all' && c.lead_status !== filters.status) return false
      if (filters.tag !== 'all' && !c.tags.includes(filters.tag)) return false
      if (filters.owner === 'unassigned' ? !!c.owner_id : filters.owner !== 'all' && c.owner_id !== filters.owner) return false
      if (filters.source !== 'all' && c.source !== filters.source) return false
      if (filters.channel !== 'all' && !(channelMap.get(c.id) ?? []).includes(filters.channel as ChannelType)) return false
      return true
    })
  }, [all, filters, segment, channelMap])

  // Clear selection of rows that fell out of view.
  useEffect(() => setSelection({}), [filters, segment])

  const sources = useMemo(() => [...new Set(all.map((c) => c.source))].sort(), [all])
  const channelTypes = useMemo(() => [...new Set([...channelMap.values()].flat())], [channelMap])

  const columns = useMemo<ColumnDef<Contact>[]>(
    () => [
      {
        id: 'select',
        enableSorting: false,
        header: ({ table }) => (
          <Checkbox
            aria-label="Select all on this page"
            checked={table.getIsAllPageRowsSelected() ? true : table.getIsSomePageRowsSelected() ? 'indeterminate' : false}
            onCheckedChange={(v) => table.toggleAllPageRowsSelected(!!v)}
          />
        ),
        cell: ({ row }) => <Checkbox aria-label={`Select ${row.original.name}`} checked={row.getIsSelected()} onCheckedChange={(v) => row.toggleSelected(!!v)} onClick={(e) => e.stopPropagation()} />,
      },
      {
        accessorKey: 'name',
        header: 'Name',
        cell: ({ row }) => (
          <div className="flex min-w-[180px] items-center gap-3">
            <Avatar name={row.original.name} src={row.original.avatar_url} size={34} />
            <div className="min-w-0">
              <div className="truncate font-semibold text-foreground">{row.original.name}</div>
              <div className="truncate text-xs text-muted-foreground">{row.original.company ?? row.original.city ?? '—'}</div>
            </div>
          </div>
        ),
      },
      { accessorKey: 'email', header: 'Email', cell: ({ getValue }) => <span className="text-muted-foreground">{(getValue() as string) ?? '—'}</span> },
      { accessorKey: 'phone', header: 'Phone', cell: ({ getValue }) => <span className="whitespace-nowrap tabular-nums text-muted-foreground">{(getValue() as string) ?? '—'}</span> },
      {
        id: 'channels',
        header: 'Channels',
        enableSorting: false,
        cell: ({ row }) => {
          const types = channelMap.get(row.original.id) ?? []
          return types.length ? (
            <div className="flex -space-x-1">
              {types.map((t) => (
                <Tooltip key={t} content={CHANNELS[t].shortLabel}>
                  <span className="rounded-full ring-2 ring-surface"><ChannelIcon type={t} size={22} rounded="full" /></span>
                </Tooltip>
              ))}
            </div>
          ) : <span className="text-muted-foreground">—</span>
        },
      },
      { accessorKey: 'lead_status', header: 'Status', cell: ({ getValue }) => <StatusBadge status={getValue() as string} /> },
      {
        accessorKey: 'lead_score',
        header: 'Score',
        cell: ({ getValue }) => {
          const v = getValue() as number
          const t = scoreTone(v)
          return (
            <span className={cn('inline-flex min-w-[64px] items-center justify-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums', t.cls)}>
              {v >= 70 && <Flame className="size-3" />}
              {v} <span className="font-medium opacity-80">{t.label}</span>
            </span>
          )
        },
      },
      { accessorKey: 'deal_value', header: 'Deal value', cell: ({ getValue }) => <span className="tabular-nums font-medium">{(getValue() as number) ? fmt.currency(getValue() as number) : '—'}</span> },
      {
        accessorKey: 'tags',
        header: 'Tags',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex w-max max-w-60 flex-wrap gap-1">
            {row.original.tags.slice(0, 3).map((t) => (
              <span key={t} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-border px-1.5 py-0.5 text-[11px] font-medium">
                <span className="size-1.5 rounded-full" style={{ background: tagColour.get(t) ?? 'var(--muted-foreground)' }} />
                {t}
              </span>
            ))}
            {row.original.tags.length > 3 && <span className="text-[11px] text-muted-foreground">+{row.original.tags.length - 3}</span>}
          </div>
        ),
      },
      {
        id: 'owner',
        accessorFn: (c) => lookup(c.owner_id)?.full_name ?? '',
        header: 'Owner',
        cell: ({ row }) => {
          const p = lookup(row.original.owner_id)
          return p ? (
            <span className="inline-flex items-center gap-2 whitespace-nowrap"><Avatar name={p.full_name} size={22} />{p.full_name.split(' ')[0]}</span>
          ) : <span className="text-muted-foreground">Unassigned</span>
        },
      },
      { accessorKey: 'source', header: 'Source', cell: ({ getValue }) => <span className="whitespace-nowrap">{sourceLabel(getValue() as string)}</span> },
      { accessorKey: 'last_seen_at', header: 'Last seen', cell: ({ getValue }) => <span className="whitespace-nowrap text-muted-foreground">{fmt.relative(getValue() as string | null)}</span> },
    ],
    [channelMap, lookup, tagColour],
  )

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, rowSelection: selection },
    getRowId: (r) => r.id,
    onSortingChange: setSorting,
    onRowSelectionChange: setSelection,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 25 } },
    autoResetPageIndex: true,
  })

  const selectedIds = Object.keys(selection).filter((k) => selection[k])
  const activeFilterCount = Object.entries(filters).filter(([k, v]) => (k === 'q' ? !!v : v !== 'all')).length
  const canEdit = can('contacts.edit')
  const canDelete = can('contacts.delete')

  const bulkPatch = async (patch: (c: Contact) => Partial<Contact>, success: string) => {
    const targets = all.filter((c) => selectedIds.includes(c.id))
    await run('Update', ['contacts'], (db) => Promise.all(targets.map((c) => db.update('contacts', c.id, patch(c)))), success)
    setSelection({})
  }
  const bulkDelete = async () => {
    await run('Delete', ['contacts'], (db) => Promise.all(selectedIds.map((id) => db.remove('contacts', id))), `${selectedIds.length} contact${selectedIds.length === 1 ? '' : 's'} deleted`)
    setSelection({})
    setConfirmDelete(false)
  }

  const exportCsv = () => {
    const data = table.getSortedRowModel().rows.map(({ original: c }) => ({
      name: c.name, email: c.email ?? '', phone: c.phone ?? '', company: c.company ?? '', city: c.city ?? '', lead_status: c.lead_status, lead_score: c.lead_score,
      deal_value: c.deal_value, tags: c.tags.join(', '), owner: lookup(c.owner_id)?.full_name ?? '', source: c.source, channels: (channelMap.get(c.id) ?? []).join(', '),
      created_at: c.created_at, last_seen_at: c.last_seen_at ?? '',
    }))
    downloadFile(`contacts-${new Date().toISOString().slice(0, 10)}.csv`, Papa.unparse(data))
  }

  const saveSegment = () => {
    if (!segName.trim()) return
    const seg = { id: crypto.randomUUID(), name: segName.trim(), filters }
    persist([...segments, seg])
    setSegment(seg.id)
    setSegName('')
    setSegOpen(false)
  }

  const pickSegment = (id: string) => {
    const custom = segments.find((s) => s.id === id)
    setSegment(id)
    setFilters(custom ? custom.filters : EMPTY)
  }

  const ownerOptions = [{ value: 'all', label: 'All owners' }, { value: 'unassigned', label: 'Unassigned' }, ...members.map((m) => ({ value: m.user_id, label: m.profile?.full_name ?? 'Member' }))]

  return (
    <>
      <PageHeader
        title="Contacts"
        description="Every lead and customer across your channels, with their full history in one place."
        actions={
          <>
            <Tooltip content={canEdit ? undefined : permissionHint('contacts.edit')}>
              <span><Button variant="outline" onClick={() => setImportOpen(true)} disabled={!canEdit}><Upload /> Import</Button></span>
            </Tooltip>
            <Button variant="outline" onClick={exportCsv} disabled={!rows.length}><Download /> Export</Button>
            <Tooltip content={canEdit ? undefined : permissionHint('contacts.edit')}>
              <span><Button onClick={() => setNewOpen(true)} disabled={!canEdit}><UserPlus /> New contact</Button></span>
            </Tooltip>
          </>
        }
      />
      <ContactsNav />

      {/* Segments */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SegmentChip active={segment === 'all'} onClick={() => pickSegment('all')} icon={Users} label="All" count={all.length} />
        {BUILT_IN.map((b) => (
          <SegmentChip key={b.id} active={segment === b.id} onClick={() => pickSegment(b.id)} icon={b.icon} label={b.label} count={all.filter(b.test).length} />
        ))}
        {segments.map((s) => (
          <SegmentChip key={s.id} active={segment === s.id} onClick={() => pickSegment(s.id)} icon={CircleDot} label={s.name} onRemove={() => { persist(segments.filter((x) => x.id !== s.id)); if (segment === s.id) pickSegment('all') }} />
        ))}
        <Popover open={segOpen} onOpenChange={setSegOpen}>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="sm" disabled={!activeFilterCount}><BookmarkPlus /> Save segment</Button>
          </PopoverTrigger>
          <PopoverContent className="space-y-3">
            <div>
              <p className="text-sm font-semibold">Save current filters</p>
              <p className="text-xs text-muted-foreground">Saved on this device for quick access.</p>
            </div>
            <Input autoFocus placeholder="e.g. Invisalign leads in Bondi" value={segName} onChange={(e) => setSegName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && saveSegment()} />
            <Button size="sm" className="w-full" onClick={saveSegment} disabled={!segName.trim()}>Save segment</Button>
          </PopoverContent>
        </Popover>
      </div>

      {/* Filters */}
      <Card className="mb-4 p-3">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(200px,1.6fr)_repeat(5,minmax(0,1fr))_auto]">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Search contacts" placeholder="Search name, email, phone, company…" className="pl-9" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
          </div>
          <Select aria-label="Lead status" value={filters.status} onValueChange={(v) => setFilters({ ...filters, status: v })} options={[{ value: 'all', label: 'All statuses' }, ...LEAD_STATUSES]} />
          <Select aria-label="Tag" value={filters.tag} onValueChange={(v) => setFilters({ ...filters, tag: v })} options={[{ value: 'all', label: 'All tags' }, ...(tagsQ.data ?? []).map((t) => ({ value: t.name, label: t.name }))]} />
          <Select aria-label="Owner" value={filters.owner} onValueChange={(v) => setFilters({ ...filters, owner: v })} options={ownerOptions} />
          <Select aria-label="Source" value={filters.source} onValueChange={(v) => setFilters({ ...filters, source: v })} options={[{ value: 'all', label: 'All sources' }, ...sources.map((s) => ({ value: s, label: sourceLabel(s) }))]} />
          <Select aria-label="Channel" value={filters.channel} onValueChange={(v) => setFilters({ ...filters, channel: v })} options={[{ value: 'all', label: 'All channels' }, ...channelTypes.map((t) => ({ value: t, label: CHANNELS[t].shortLabel }))]} />
          <Button variant="ghost" onClick={() => { setFilters(EMPTY); setSegment('all') }} disabled={!activeFilterCount && segment === 'all'}>
            <X /> Clear
          </Button>
        </div>
      </Card>

      {/* Bulk actions */}
      <AnimatePresence>
        {selectedIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -8, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -8, height: 0 }}
            className="overflow-hidden"
          >
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-primary/40 bg-primary-soft px-3 py-2">
              <span className="mr-1 text-sm font-semibold">{selectedIds.length} selected</span>
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button size="sm" variant="outline" disabled={!canEdit}><TagIcon /> Add tag</Button></DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
                  <DropdownMenuLabel>Add tag</DropdownMenuLabel>
                  {(tagsQ.data ?? []).map((t) => (
                    <DropdownMenuItem key={t.id} onSelect={() => bulkPatch((c) => ({ tags: [...new Set([...c.tags, t.name])] }), `Tagged ${selectedIds.length} contacts “${t.name}”`)}>
                      <span className="size-2.5 rounded-full" style={{ background: t.colour }} /> {t.name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button size="sm" variant="outline" disabled={!canEdit}><Filter /> Change status</Button></DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {LEAD_STATUSES.map((s) => (
                    <DropdownMenuItem key={s.value} onSelect={() => bulkPatch(() => ({ lead_status: s.value as LeadStatus }), `Status set to ${s.label}`)}>
                      <StatusBadge status={s.value} />
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button size="sm" variant="outline" disabled={!canEdit}><UserRound /> Assign owner</Button></DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem onSelect={() => bulkPatch(() => ({ owner_id: null }), 'Owner removed')}><UserX /> Unassigned</DropdownMenuItem>
                  {members.filter((m) => m.role !== 'viewer').map((m) => (
                    <DropdownMenuItem key={m.user_id} onSelect={() => bulkPatch(() => ({ owner_id: m.user_id }), `Assigned to ${m.profile?.full_name}`)}>
                      <Avatar name={m.profile?.full_name ?? '?'} size={20} /> {m.profile?.full_name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <Tooltip content={canDelete ? undefined : permissionHint('contacts.delete')}>
                <span><Button size="sm" variant="outline" className="text-danger" onClick={() => setConfirmDelete(true)} disabled={!canDelete}><Trash2 /> Delete</Button></span>
              </Tooltip>
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSelection({})}>Clear selection</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Table */}
      {contactsQ.isError ? (
        <ErrorState error={contactsQ.error} onRetry={() => contactsQ.refetch()} />
      ) : (
        <Card className="overflow-hidden">
          {contactsQ.isLoading ? (
            <TableSkeleton />
          ) : !all.length ? (
            <EmptyState
              icon={Users}
              title="No contacts yet"
              description="Contacts are created automatically when people message you, comment or submit a lead form. You can also add or import them."
              action={<><Button onClick={() => setNewOpen(true)} disabled={!canEdit}><UserPlus /> New contact</Button><Button variant="outline" onClick={() => setImportOpen(true)} disabled={!canEdit}><Upload /> Import CSV</Button></>}
            />
          ) : !rows.length ? (
            <EmptyState compact icon={Filter} title="No contacts match" description="Try a different search or clear your filters." action={<Button variant="outline" onClick={() => { setFilters(EMPTY); setSegment('all') }}>Clear filters</Button>} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-border bg-muted/50">
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id}>
                      {hg.headers.map((h) => {
                        const sorted = h.column.getIsSorted()
                        return (
                          <th key={h.id} className={cn('whitespace-nowrap px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground', h.id === 'select' && 'w-10 pl-4')}>
                            {h.column.getCanSort() ? (
                              <button className="inline-flex items-center gap-1 hover:text-foreground" onClick={h.column.getToggleSortingHandler()}>
                                {flexRender(h.column.columnDef.header, h.getContext())}
                                {sorted === 'asc' ? <ArrowUp className="size-3.5" /> : sorted === 'desc' ? <ArrowDown className="size-3.5" /> : <ArrowUpDown className="size-3.5 opacity-40" />}
                              </button>
                            ) : flexRender(h.column.columnDef.header, h.getContext())}
                          </th>
                        )
                      })}
                    </tr>
                  ))}
                </thead>
                <tbody>
                  {table.getRowModel().rows.map((row, i) => (
                    <motion.tr
                      key={row.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: Math.min(i * 0.012, 0.25) }}
                      onClick={() => navigate(`/contacts/${row.original.id}`)}
                      className={cn('cursor-pointer border-b border-border/60 transition-colors last:border-0 hover:bg-muted/50', row.getIsSelected() && 'bg-primary-soft/60 hover:bg-primary-soft')}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className={cn('px-3 py-2.5 align-middle', cell.column.id === 'select' && 'pl-4')} onClick={cell.column.id === 'select' ? (e) => e.stopPropagation() : undefined}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {rows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm">
              <span className="text-muted-foreground">
                Showing {table.getState().pagination.pageIndex * table.getState().pagination.pageSize + 1}–
                {Math.min(rows.length, (table.getState().pagination.pageIndex + 1) * table.getState().pagination.pageSize)} of {rows.length}
              </span>
              <div className="flex items-center gap-2">
                <Select aria-label="Rows per page" triggerClassName="h-8 w-[110px]" value={String(table.getState().pagination.pageSize)} onValueChange={(v) => table.setPageSize(Number(v))} options={[25, 50, 100].map((n) => ({ value: String(n), label: `${n} / page` }))} />
                <Button size="icon-sm" variant="outline" aria-label="Previous page" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}><ChevronLeft /></Button>
                <span className="tabular-nums text-muted-foreground">{table.getState().pagination.pageIndex + 1} / {table.getPageCount()}</span>
                <Button size="icon-sm" variant="outline" aria-label="Next page" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}><ChevronRight /></Button>
              </div>
            </div>
          )}
        </Card>
      )}

      <NewContactDialog open={newOpen} onOpenChange={setNewOpen} />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} existing={all} />
      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent size="sm" title={`Delete ${selectedIds.length} contact${selectedIds.length === 1 ? '' : 's'}?`} description="Their profiles will be removed. Conversations and call history stay in the inbox. This can’t be undone.">
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>Cancel</Button>
            <Button variant="destructive" onClick={bulkDelete}><Trash2 /> Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

function SegmentChip({ active, onClick, icon: Icon, label, count, onRemove }: { active: boolean; onClick: () => void; icon: typeof Flame; label: string; count?: number; onRemove?: () => void }) {
  return (
    <span className={cn('group relative inline-flex items-center rounded-full border text-[13px] font-medium transition', active ? 'border-primary bg-primary text-primary-foreground shadow-soft' : 'border-border bg-surface text-foreground hover:bg-muted')}>
      <button onClick={onClick} className={cn('inline-flex items-center gap-1.5 py-1.5 pl-3', onRemove ? 'pr-1' : 'pr-3')} aria-pressed={active}>
        <Icon className="size-3.5" />
        {label}
        {count != null && <span className={cn('rounded-full px-1.5 text-[11px] font-semibold tabular-nums', active ? 'bg-dark/10' : 'bg-muted text-muted-foreground')}>{count}</span>}
      </button>
      {onRemove && (
        <button onClick={onRemove} aria-label={`Delete segment ${label}`} className="mr-1.5 rounded-full p-0.5 opacity-70 hover:opacity-100">
          <X className="size-3" />
        </button>
      )}
    </span>
  )
}

function TableSkeleton() {
  return (
    <div className="divide-y divide-border/60">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3">
          <Skeleton className="size-4 rounded" />
          <Skeleton className="size-9 rounded-full" />
          <div className="w-40 space-y-1.5"><Skeleton className="h-3.5 w-28" /><Skeleton className="h-3 w-20" /></div>
          <Skeleton className="hidden h-3.5 w-44 md:block" />
          <Skeleton className="hidden h-3.5 w-28 lg:block" />
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="ml-auto h-5 w-16 rounded-full" />
        </div>
      ))}
    </div>
  )
}
