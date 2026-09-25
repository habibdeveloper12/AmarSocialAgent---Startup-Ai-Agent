// Unified cross-platform campaigns table (TanStack Table v8): sortable, filterable, column
// customisation persisted in localStorage, totals row, and drill-down into ad sets → ads.

import {
  flexRender, getCoreRowModel, getSortedRowModel, useReactTable,
  type ColumnDef, type ColumnOrderState, type SortingState, type VisibilityState,
} from '@tanstack/react-table'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, ChevronsUpDown, Columns3, Megaphone, Plus, RotateCcw, Search, SearchX } from 'lucide-react'
import type * as React from 'react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { AdPlatform } from '@shared/channels.ts'
import { AD_PLATFORMS } from '@shared/channels.ts'
import type { AdCampaign, AdStatus } from '@shared/types.ts'
import { EmptyState, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/overlays'
import { Card, Input, Skeleton } from '@/components/ui/primitives'
import { Checkbox, Select } from '@/components/ui/form-controls'
import { useList } from '@/data/hooks'
import { cn, fmt } from '@/lib/utils'
import { BudgetDialog, CampaignActionsMenu } from './actions'
import type { CampaignRow } from './data'
import { derive, money, money2, PLATFORM_ORDER, roasFmt, STATUS_OPTIONS, sumAgg } from './lib'
import { PlatformIcon } from './ui'

const STORAGE_KEY = 'asc-ads-columns-v1'

interface ColMeta {
  label: string
  numeric?: boolean
  total?: (rows: CampaignRow[]) => string
  hideable?: boolean
}

const totals = (rows: CampaignRow[]) => derive(sumAgg(rows))

const COLUMNS: ColumnDef<CampaignRow>[] = [
  {
    id: 'expand', header: '', enableSorting: false, size: 36,
    meta: { label: 'Expand', hideable: false } satisfies ColMeta,
  },
  {
    id: 'platform', accessorKey: 'platform', header: 'Platform',
    cell: ({ row }) => (
      <span className="inline-flex items-center gap-2 whitespace-nowrap">
        <PlatformIcon platform={row.original.platform} size={22} />
        <span className="hidden text-xs text-muted-foreground xl:inline">{AD_PLATFORMS[row.original.platform].label.replace(' Ads', '')}</span>
      </span>
    ),
    meta: { label: 'Platform', total: () => '' } satisfies ColMeta,
  },
  {
    id: 'name', accessorKey: 'name', header: 'Campaign',
    cell: ({ row }) => (
      <div className="min-w-48 max-w-72">
        <Link to={`/ads/campaigns/${row.original.id}`} onClick={(e) => e.stopPropagation()} className="block truncate font-medium text-foreground hover:text-[#2b6cb0] hover:underline dark:hover:text-accent">
          {row.original.name}
        </Link>
        <div className="truncate text-xs capitalize text-muted-foreground">{row.original.objective} · {row.original.accountName}</div>
      </div>
    ),
    meta: { label: 'Campaign', hideable: false, total: (rows) => `Total · ${rows.length} campaign${rows.length === 1 ? '' : 's'}` } satisfies ColMeta,
  },
  {
    id: 'status', accessorKey: 'status', header: 'Status',
    cell: ({ getValue }) => <StatusBadge status={getValue<string>()} />,
    meta: { label: 'Status', total: () => '' } satisfies ColMeta,
  },
  { id: 'daily_budget', accessorKey: 'daily_budget', header: 'Daily budget', cell: ({ getValue }) => money(getValue<number>()), meta: { label: 'Daily budget', numeric: true, total: (r) => money(r.filter((x) => x.status === 'active').reduce((s, x) => s + x.daily_budget, 0)) } satisfies ColMeta },
  { id: 'spend', accessorKey: 'spend', header: 'Spend', cell: ({ getValue }) => money(getValue<number>()), meta: { label: 'Spend', numeric: true, total: (r) => money(totals(r).spend) } satisfies ColMeta },
  { id: 'impressions', accessorKey: 'impressions', header: 'Impressions', cell: ({ getValue }) => fmt.number(getValue<number>()), meta: { label: 'Impressions', numeric: true, total: (r) => fmt.number(totals(r).impressions) } satisfies ColMeta },
  { id: 'clicks', accessorKey: 'clicks', header: 'Clicks', cell: ({ getValue }) => fmt.number(getValue<number>()), meta: { label: 'Clicks', numeric: true, total: (r) => fmt.number(totals(r).clicks) } satisfies ColMeta },
  { id: 'ctr', accessorKey: 'ctr', header: 'CTR', cell: ({ getValue }) => fmt.percent(getValue<number>(), 2), meta: { label: 'CTR', numeric: true, total: (r) => fmt.percent(totals(r).ctr, 2) } satisfies ColMeta },
  { id: 'cpc', accessorKey: 'cpc', header: 'CPC', cell: ({ row }) => (row.original.clicks ? money2(row.original.cpc) : '—'), meta: { label: 'CPC', numeric: true, total: (r) => money2(totals(r).cpc) } satisfies ColMeta },
  { id: 'leads', accessorKey: 'leads', header: 'Leads', cell: ({ getValue }) => fmt.number(getValue<number>()), meta: { label: 'Leads', numeric: true, total: (r) => fmt.number(totals(r).leads) } satisfies ColMeta },
  { id: 'cpl', accessorKey: 'cpl', header: 'CPL', cell: ({ row }) => (row.original.leads ? money2(row.original.cpl) : '—'), sortingFn: (a, b) => (a.original.leads ? a.original.cpl : Infinity) - (b.original.leads ? b.original.cpl : Infinity), meta: { label: 'CPL', numeric: true, total: (r) => money2(totals(r).cpl) } satisfies ColMeta },
  { id: 'roas', accessorKey: 'roas', header: 'ROAS', cell: ({ row }) => (row.original.spend ? roasFmt(row.original.roas) : '—'), meta: { label: 'ROAS', numeric: true, total: (r) => roasFmt(totals(r).roas) } satisfies ColMeta },
  { id: 'actions', header: '', enableSorting: false, meta: { label: 'Actions', hideable: false, total: () => '' } satisfies ColMeta },
]

const DEFAULT_ORDER = COLUMNS.map((c) => c.id!)
const DEFAULT_VISIBILITY: VisibilityState = { impressions: false }

function loadPrefs(): { order: ColumnOrderState; visibility: VisibilityState } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const p = JSON.parse(raw) as { order: string[]; visibility: VisibilityState }
      // keep any new columns that didn't exist when prefs were saved
      const order = [...p.order.filter((id) => DEFAULT_ORDER.includes(id)), ...DEFAULT_ORDER.filter((id) => !p.order.includes(id))]
      return { order, visibility: p.visibility ?? DEFAULT_VISIBILITY }
    }
  } catch { /* ignore */ }
  return { order: DEFAULT_ORDER, visibility: DEFAULT_VISIBILITY }
}

export function CampaignsTable({ rows, loading }: { rows: CampaignRow[]; loading?: boolean }) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [platform, setPlatform] = useState<AdPlatform | 'all'>('all')
  const [status, setStatus] = useState<AdStatus | 'all'>('all')
  const [sorting, setSorting] = useState<SortingState>([{ id: 'spend', desc: true }])
  const [prefs, setPrefs] = useState(loadPrefs)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [budgetFor, setBudgetFor] = useState<AdCampaign | null>(null)

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)) } catch { /* ignore */ }
  }, [prefs])

  const platforms = useMemo(() => PLATFORM_ORDER.filter((p) => rows.some((r) => r.platform === p)), [rows])
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) => (platform === 'all' || r.platform === platform) && (status === 'all' || r.status === status) && (!q || r.name.toLowerCase().includes(q) || r.accountName.toLowerCase().includes(q)))
  }, [rows, search, platform, status])

  const table = useReactTable({
    data: filtered,
    columns: COLUMNS,
    state: { sorting, columnOrder: prefs.order, columnVisibility: prefs.visibility },
    onSortingChange: setSorting,
    onColumnOrderChange: (u) => setPrefs((p) => ({ ...p, order: typeof u === 'function' ? u(p.order) : u })),
    onColumnVisibilityChange: (u) => setPrefs((p) => ({ ...p, visibility: typeof u === 'function' ? u(p.visibility) : u })),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getRowId: (r) => r.id,
  })
  const visibleCols = table.getVisibleLeafColumns()

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-border/70 p-4 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search campaigns or accounts…" className="pl-9" aria-label="Search campaigns" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Filter by platform"
            className="w-40"
            value={platform}
            onValueChange={(v) => setPlatform(v as AdPlatform | 'all')}
            options={[{ value: 'all', label: 'All platforms' }, ...platforms.map((p) => ({ value: p, label: AD_PLATFORMS[p].label }))]}
          />
          <Select aria-label="Filter by status" className="w-36" value={status} onValueChange={(v) => setStatus(v as AdStatus | 'all')} options={STATUS_OPTIONS} />
          <ColumnCustomiser table={table} onReset={() => setPrefs({ order: DEFAULT_ORDER, visibility: DEFAULT_VISIBILITY })} />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3 p-4">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState icon={Megaphone} title="No campaigns yet" description="Create your first campaign or connect an ad account to import existing ones." action={<Button onClick={() => navigate('/ads/new')}><Plus /> Create campaign</Button>} />
      ) : filtered.length === 0 ? (
        <EmptyState compact icon={SearchX} title="No campaigns match your filters" description="Try a different search term, platform or status." action={<Button variant="outline" size="sm" onClick={() => { setSearch(''); setPlatform('all'); setStatus('all') }}><RotateCcw /> Clear filters</Button>} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="border-b border-border/70 bg-muted/40">
                  {hg.headers.map((h) => {
                    const meta = h.column.columnDef.meta as ColMeta
                    const sorted = h.column.getIsSorted()
                    return (
                      <th key={h.id} className={cn('whitespace-nowrap px-3 py-2.5 text-xs font-semibold text-muted-foreground', meta.numeric ? 'text-right' : 'text-left', h.id === 'expand' && 'w-9 pl-4 pr-0')} aria-sort={sorted ? (sorted === 'asc' ? 'ascending' : 'descending') : undefined}>
                        {h.column.getCanSort() ? (
                          <button onClick={h.column.getToggleSortingHandler()} className={cn('inline-flex items-center gap-1 rounded hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring', sorted && 'text-foreground')}>
                            {flexRender(h.column.columnDef.header, h.getContext())}
                            {sorted === 'asc' ? <ArrowUp className="size-3.5" /> : sorted === 'desc' ? <ArrowDown className="size-3.5" /> : <ChevronsUpDown className="size-3.5 opacity-50" />}
                          </button>
                        ) : flexRender(h.column.columnDef.header, h.getContext())}
                      </th>
                    )
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => {
                const open = !!expanded[row.id]
                return (
                  <FragmentRow key={row.id}>
                    <tr className={cn('group border-b border-border/50 transition-colors hover:bg-muted/40', open && 'bg-muted/30')}>
                      {row.getVisibleCells().map((cell) => {
                        const meta = cell.column.columnDef.meta as ColMeta
                        if (cell.column.id === 'expand') {
                          return (
                            <td key={cell.id} className="w-9 py-2 pl-4 pr-0">
                              <button aria-expanded={open} aria-label={open ? `Collapse ${row.original.name}` : `Show ad sets for ${row.original.name}`} onClick={() => setExpanded((e) => ({ ...e, [row.id]: !open }))} className="flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground">
                                <ChevronRight className={cn('size-4 transition-transform', open && 'rotate-90')} />
                              </button>
                            </td>
                          )
                        }
                        if (cell.column.id === 'actions') {
                          return <td key={cell.id} className="py-2 pr-3 text-right"><CampaignActionsMenu campaign={row.original} onEditBudget={setBudgetFor} /></td>
                        }
                        return <td key={cell.id} className={cn('px-3 py-2.5', meta.numeric && 'text-right tabular-nums')}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                      })}
                    </tr>
                    <AnimatePresence initial={false}>
                      {open && (
                        <tr className="border-b border-border/50 bg-muted/20">
                          <td colSpan={visibleCols.length} className="p-0">
                            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
                              <DrillDown campaignId={row.original.id} />
                            </motion.div>
                          </td>
                        </tr>
                      )}
                    </AnimatePresence>
                  </FragmentRow>
                )
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border bg-muted/50 font-semibold">
                {visibleCols.map((col) => {
                  const meta = col.columnDef.meta as ColMeta
                  return <td key={col.id} className={cn('whitespace-nowrap px-3 py-3 text-[13px]', meta.numeric && 'text-right tabular-nums')}>{meta.total ? meta.total(filtered) : ''}</td>
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <BudgetDialog campaign={budgetFor} open={!!budgetFor} onOpenChange={(o) => !o && setBudgetFor(null)} />
    </Card>
  )
}

const FragmentRow = ({ children }: { children: React.ReactNode }) => <>{children}</>

function ColumnCustomiser({ table, onReset }: { table: ReturnType<typeof useReactTable<CampaignRow>>; onReset: () => void }) {
  const order = table.getState().columnOrder
  const cols = order.map((id) => table.getColumn(id)!).filter((c) => (c.columnDef.meta as ColMeta).hideable !== false)
  const move = (id: string, dir: -1 | 1) => {
    const hideable = cols.map((c) => c.id)
    const i = hideable.indexOf(id)
    const j = i + dir
    if (j < 0 || j >= hideable.length) return
    const next = [...order]
    const a = next.indexOf(hideable[i]), b = next.indexOf(hideable[j])
    ;[next[a], next[b]] = [next[b], next[a]]
    table.setColumnOrder(next)
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-10"><Columns3 /> Columns</Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-2">
        <div className="flex items-center justify-between px-2 pb-2 pt-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Customise columns</span>
          <button onClick={onReset} className="text-xs font-medium text-[#2b6cb0] hover:underline dark:text-accent">Reset</button>
        </div>
        <ul className="space-y-0.5">
          {cols.map((c, i) => (
            <motion.li layout key={c.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-muted">
              <Checkbox id={`col-${c.id}`} checked={c.getIsVisible()} onCheckedChange={(v) => c.toggleVisibility(!!v)} />
              <label htmlFor={`col-${c.id}`} className="flex-1 cursor-pointer text-sm">{(c.columnDef.meta as ColMeta).label}</label>
              <button aria-label={`Move ${(c.columnDef.meta as ColMeta).label} up`} disabled={i === 0} onClick={() => move(c.id, -1)} className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"><ArrowUp className="size-3.5" /></button>
              <button aria-label={`Move ${(c.columnDef.meta as ColMeta).label} down`} disabled={i === cols.length - 1} onClick={() => move(c.id, 1)} className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"><ArrowDown className="size-3.5" /></button>
            </motion.li>
          ))}
        </ul>
        <p className="px-2 pb-1 pt-2 text-[11px] text-muted-foreground">Saved on this device.</p>
      </PopoverContent>
    </Popover>
  )
}

/** Campaign → ad sets → ads. Ad sets and ads report lifetime totals from the platform. */
function DrillDown({ campaignId }: { campaignId: string }) {
  const sets = useList('ad_sets', undefined, { key: ['all'] })
  const ads = useList('ads', undefined, { key: ['all'] })
  const [openSet, setOpenSet] = useState<string | null>(null)
  const mySets = (sets.data ?? []).filter((s) => s.campaign_id === campaignId)
  if (sets.isLoading || ads.isLoading) return <div className="space-y-2 p-4 pl-14"><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-full" /></div>
  if (!mySets.length) return <p className="px-14 py-4 text-sm text-muted-foreground">This campaign has no ad sets yet.</p>
  return (
    <div className="py-3 pl-12 pr-4">
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Ad sets · lifetime totals</div>
      <div className="overflow-hidden rounded-xl border border-border/70 bg-surface">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b border-border/60 text-xs text-muted-foreground">
              <th className="w-8" />
              <th className="px-3 py-2 text-left font-semibold">Ad set</th>
              <th className="px-3 py-2 text-left font-semibold">Status</th>
              <th className="px-3 py-2 text-right font-semibold">Budget</th>
              <th className="px-3 py-2 text-right font-semibold">Spend</th>
              <th className="px-3 py-2 text-right font-semibold">Clicks</th>
              <th className="px-3 py-2 text-right font-semibold">Leads</th>
              <th className="px-3 py-2 text-right font-semibold">CPL</th>
            </tr>
          </thead>
          <tbody>
            {mySets.map((s) => {
              const d = derive(s.totals)
              const setAds = (ads.data ?? []).filter((a) => a.ad_set_id === s.id)
              const isOpen = openSet === s.id
              return (
                <FragmentRow key={s.id}>
                  <tr className="border-b border-border/40 last:border-0 hover:bg-muted/40">
                    <td className="pl-2">
                      <button aria-expanded={isOpen} aria-label={isOpen ? `Hide ads in ${s.name}` : `Show ads in ${s.name}`} onClick={() => setOpenSet(isOpen ? null : s.id)} className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted">
                        <ChevronDown className={cn('size-3.5 transition-transform', !isOpen && '-rotate-90')} />
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-medium">{s.name}</div>
                      <div className="text-xs text-muted-foreground">{s.audience_summary} · {setAds.length} ad{setAds.length === 1 ? '' : 's'}</div>
                    </td>
                    <td className="px-3 py-2"><StatusBadge status={s.status} /></td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(s.daily_budget)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(d.spend)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{fmt.number(d.clicks)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{fmt.number(d.leads)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{d.leads ? money2(d.cpl) : '—'}</td>
                  </tr>
                  {isOpen && setAds.map((a) => {
                    const ad = derive(a.totals)
                    return (
                      <tr key={a.id} className="border-b border-border/40 bg-muted/30 last:border-0">
                        <td />
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2.5 pl-3">
                            {a.creative.media_url ? <img src={a.creative.media_url} alt="" className="size-8 rounded-md object-cover" /> : <span className="size-8 rounded-md bg-muted" />}
                            <div className="min-w-0">
                              <div className="truncate font-medium">{a.name}</div>
                              {a.rejection_reason && <div className="truncate text-xs text-[#a3271e] dark:text-[#ff9b92]">{a.rejection_reason}</div>}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2"><StatusBadge status={a.status} /></td>
                        <td className="px-3 py-2 text-right text-muted-foreground">—</td>
                        <td className="px-3 py-2 text-right tabular-nums">{money(ad.spend)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{fmt.number(ad.clicks)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{fmt.number(ad.leads)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{ad.leads ? money2(ad.cpl) : '—'}</td>
                      </tr>
                    )
                  })}
                </FragmentRow>
              )
            })}
          </tbody>
        </table>
      </div>
      <Link to={`/ads/campaigns/${campaignId}`} className="mt-2 inline-flex text-xs font-medium text-[#2b6cb0] hover:underline dark:text-accent">Open campaign details →</Link>
    </div>
  )
}
