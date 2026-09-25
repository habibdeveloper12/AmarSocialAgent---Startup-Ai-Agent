import { ChevronLeft, ChevronRight, Download, ScrollText, Search } from 'lucide-react'
import { useState } from 'react'
import { f, type Filter } from '@shared/db.ts'
import { useWorkspace } from '@/app/session'
import { useList } from '@/data/hooks'
import { EmptyState, ListSkeleton } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Avatar, Select } from '@/components/ui/form-controls'
import { Badge, Input } from '@/components/ui/primitives'
import { permissionHint } from '@/lib/permissions'
import { downloadFile, fmt } from '@/lib/utils'
import { SectionCard } from './shared'

const PAGE = 8

const humanise = (action: string) => {
  const [obj, verb] = action.split('.')
  return `${(obj ?? '').replace(/_/g, ' ')} ${(verb ?? '').replace(/_/g, ' ')}`.trim().replace(/^./, (c) => c.toUpperCase())
}

export function AuditLogCard() {
  const { can } = useWorkspace()
  const allowed = can('settings.manage')
  const [search, setSearch] = useState('')
  const [action, setAction] = useState('all')
  const [page, setPage] = useState(0)

  const filters: Filter[] = [...(action !== 'all' ? [f.eq('action', action)] : []), ...(search.trim() ? [f.search(['actor_name', 'action', 'target'], search.trim())] : [])]
  const all = useList('audit_logs', { order: [{ column: 'created_at', ascending: false }] }, { enabled: allowed })
  const q = useList('audit_logs', { filters, order: [{ column: 'created_at', ascending: false }], limit: PAGE + 1, offset: page * PAGE }, { enabled: allowed })
  const rows = (q.data ?? []).slice(0, PAGE)
  const hasNext = (q.data?.length ?? 0) > PAGE
  const actions = [...new Set((all.data ?? []).map((r) => r.action))].sort()

  const exportCsv = () => {
    const lines = [['When', 'Actor', 'Action', 'Target', 'IP'], ...(all.data ?? []).map((r) => [r.created_at, r.actor_name, r.action, r.target, r.ip ?? ''])]
    downloadFile('audit-log.csv', lines.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n'))
  }

  if (!allowed) {
    return (
      <SectionCard title="Audit log" description="A record of important changes made in this workspace.">
        <EmptyState compact icon={ScrollText} title="Admins only" description={`${permissionHint('settings.manage')} to view the audit log.`} action={<Button size="sm" variant="outline" disabled>View audit log</Button>} />
      </SectionCard>
    )
  }

  return (
    <SectionCard
      title="Audit log"
      description="A record of important changes made in this workspace."
      actions={<Button size="sm" variant="outline" onClick={exportCsv} disabled={!all.data?.length}><Download /> Export CSV</Button>}
      bodyClassName="px-0 pb-0"
    >
      <div className="flex flex-col gap-2 px-5 pb-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(0) }} placeholder="Search by person, action or target" className="pl-9" aria-label="Search audit log" />
        </div>
        <Select value={action} onValueChange={(v) => { setAction(v); setPage(0) }} className="sm:w-52" aria-label="Filter by action" options={[{ value: 'all', label: 'All actions' }, ...actions.map((a) => ({ value: a, label: humanise(a) }))]} />
      </div>
      {q.isLoading ? (
        <ListSkeleton rows={5} className="px-5 pb-5" />
      ) : !rows.length ? (
        <EmptyState
          compact
          icon={ScrollText}
          title={filters.length ? 'No matching events' : 'No activity yet'}
          description={filters.length ? 'Try a different search or action filter.' : 'Changes to members, channels and settings will appear here.'}
          action={filters.length ? <Button size="sm" variant="outline" onClick={() => { setSearch(''); setAction('all'); setPage(0) }}>Clear filters</Button> : <Button size="sm" variant="outline" onClick={() => q.refetch()}>Refresh</Button>}
        />
      ) : (
        <>
          <div className="overflow-x-auto border-t border-border/70">
            <table className="w-full min-w-[700px] text-sm">
              <thead>
                <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <th className="px-5 py-2.5 font-semibold">When</th>
                  <th className="px-3 py-2.5 font-semibold">Who</th>
                  <th className="px-3 py-2.5 font-semibold">Action</th>
                  <th className="px-3 py-2.5 font-semibold">Target</th>
                  <th className="px-5 py-2.5 font-semibold">IP address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/40">
                    <td className="whitespace-nowrap px-5 py-3" title={fmt.dateTime(r.created_at)}>
                      <div>{fmt.relative(r.created_at)}</div>
                      <div className="text-xs text-muted-foreground">{fmt.dateTime(r.created_at)}</div>
                    </td>
                    <td className="px-3 py-3"><span className="inline-flex items-center gap-2"><Avatar name={r.actor_name} size={24} />{r.actor_name}</span></td>
                    <td className="px-3 py-3"><Badge variant="outline">{humanise(r.action)}</Badge></td>
                    <td className="px-3 py-3">{r.target}</td>
                    <td className="px-5 py-3 font-mono text-xs text-muted-foreground">{r.ip ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-border/70 px-5 py-3 text-xs text-muted-foreground">
            <span>Showing {page * PAGE + 1}–{page * PAGE + rows.length}</span>
            <div className="flex items-center gap-1">
              <Button size="icon-sm" variant="ghost" aria-label="Previous page" disabled={page === 0} onClick={() => setPage((p) => p - 1)}><ChevronLeft /></Button>
              <span className="px-1">Page {page + 1}</span>
              <Button size="icon-sm" variant="ghost" aria-label="Next page" disabled={!hasNext} onClick={() => setPage((p) => p + 1)}><ChevronRight /></Button>
            </div>
          </div>
        </>
      )}
    </SectionCard>
  )
}
