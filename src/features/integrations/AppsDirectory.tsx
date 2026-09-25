// Apps directory: catalogue cards joined with the workspace's `integrations` rows.

import { motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Clock, LayoutGrid, MoreHorizontal, Plug, RefreshCw, Search, Settings2, Unplug } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import type { Integration } from '@shared/types.ts'
import { CardGridSkeleton, EmptyState, ErrorState, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/overlays'
import { Badge, Card, Input } from '@/components/ui/primitives'
import { useList, useUpdate } from '@/data/hooks'
import { cn, fmt } from '@/lib/utils'
import { CATEGORIES, INTEGRATIONS, type IntegrationDef } from './catalogue'
import { ConfigureSheet } from './ConfigureSheet'
import { ConnectDialog } from './ConnectDialog'
import { AppTile, ConfirmDialog, Guarded } from './parts'

type Status = Integration['status']
const statusOf = (row?: Integration): Status => row?.status ?? 'disconnected'

export function AppsDirectory() {
  const [params, setParams] = useSearchParams()
  const category = params.get('category') ?? 'all'
  const [query, setQuery] = useState('')
  const rowsQ = useList('integrations')
  const update = useUpdate('integrations')

  const [connecting, setConnecting] = useState<IntegrationDef | null>(null)
  const [connectOpen, setConnectOpen] = useState(false)
  const [configuring, setConfiguring] = useState<string | null>(null)
  const [disconnecting, setDisconnecting] = useState<IntegrationDef | null>(null)

  const byProvider = useMemo(() => new Map((rowsQ.data ?? []).map((r) => [r.provider, r])), [rowsQ.data])
  const counts = useMemo(() => {
    const s = INTEGRATIONS.map((d) => statusOf(byProvider.get(d.provider)))
    return { connected: s.filter((x) => x === 'connected').length, error: s.filter((x) => x === 'error').length, available: s.filter((x) => x === 'disconnected').length }
  }, [byProvider])

  const q = query.trim().toLowerCase()
  const rank: Record<Status, number> = { error: 0, connected: 1, disconnected: 2 }
  const visible = INTEGRATIONS
    .filter((d) => category === 'all' || d.category === category)
    .filter((d) => !q || `${d.name} ${d.category} ${d.description}`.toLowerCase().includes(q))
    .sort((a, b) => rank[statusOf(byProvider.get(a.provider))] - rank[statusOf(byProvider.get(b.provider))])

  const setCategory = (v: string) => setParams((p) => { if (v === 'all') p.delete('category'); else p.set('category', v); return p }, { replace: true })
  const openConnect = (d: IntegrationDef) => { setConnecting(d); setConnectOpen(true) }

  const confirmDisconnect = () => {
    const d = disconnecting
    const row = d && byProvider.get(d.provider)
    if (!d || !row) return
    update.mutate(
      { id: row.id, patch: { status: 'disconnected', connected_at: null, config: { ...row.config, key_hint: undefined, account: undefined, error: undefined } } },
      { onSuccess: () => { toast.success(`${d.name} disconnected`, { description: 'Your settings were kept in case you reconnect.' }); setDisconnecting(null); setConfiguring(null) } },
    )
  }

  const cfgDef = INTEGRATIONS.find((d) => d.provider === configuring) ?? null
  const cfgRow = configuring ? byProvider.get(configuring) ?? null : null

  return (
    <>
      <div className="mb-5 grid grid-cols-3 gap-3">
        <Summary icon={CheckCircle2} label="Connected" value={rowsQ.isLoading ? '—' : counts.connected} tone="bg-success-soft text-[#1f6e4a] dark:text-[#7fd8ad]" />
        <Summary icon={AlertTriangle} label="Need attention" value={rowsQ.isLoading ? '—' : counts.error} tone={counts.error ? 'bg-danger-soft text-danger' : 'bg-muted text-muted-foreground'} />
        <Summary icon={LayoutGrid} label="Available" value={rowsQ.isLoading ? '—' : counts.available} tone="bg-accent-soft text-foreground" />
      </div>

      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:pb-0" role="tablist" aria-label="Filter by category">
          {['all', ...CATEGORIES].map((c) => (
            <button
              key={c}
              role="tab"
              aria-selected={category === c}
              onClick={() => setCategory(c)}
              className={cn(
                'shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-ring',
                category === c ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-surface text-muted-foreground hover:text-foreground',
              )}
            >
              {c === 'all' ? 'All apps' : c}
            </button>
          ))}
        </div>
        <div className="relative lg:ml-auto lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search apps…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search apps" />
        </div>
      </div>

      {rowsQ.isLoading ? (
        <CardGridSkeleton count={9} />
      ) : rowsQ.isError ? (
        <ErrorState error={rowsQ.error} onRetry={() => rowsQ.refetch()} />
      ) : visible.length === 0 ? (
        <Card>
          <EmptyState icon={Plug} title="No apps match" description={q ? `Nothing matches “${query}”${category !== 'all' ? ` in ${category}` : ''}.` : 'There are no apps in this category yet.'} action={<Button variant="outline" onClick={() => { setQuery(''); setCategory('all') }}>Show all apps</Button>} />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((d, i) => (
            <motion.div key={d.provider} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.025 }}>
              <AppCard def={d} row={byProvider.get(d.provider)} onConnect={() => openConnect(d)} onConfigure={() => setConfiguring(d.provider)} onDisconnect={() => setDisconnecting(d)} />
            </motion.div>
          ))}
        </div>
      )}

      <ConnectDialog
        def={connecting}
        existing={connecting ? byProvider.get(connecting.provider) ?? null : null}
        open={connectOpen}
        onOpenChange={setConnectOpen}
        onConfigure={() => connecting && setConfiguring(connecting.provider)}
      />
      <ConfigureSheet
        def={cfgDef}
        row={cfgRow}
        open={!!cfgDef && !!cfgRow}
        onOpenChange={(v) => !v && setConfiguring(null)}
        onDisconnect={() => cfgDef && setDisconnecting(cfgDef)}
        onReconnect={() => { if (cfgDef) { setConfiguring(null); openConnect(cfgDef) } }}
      />
      <ConfirmDialog
        open={!!disconnecting}
        onOpenChange={(v) => !v && setDisconnecting(null)}
        title={`Disconnect ${disconnecting?.name ?? ''}?`}
        description={<>Syncing stops straight away and stored credentials are deleted. AI agents and automations that rely on {disconnecting?.name} will skip those steps until you reconnect.</>}
        confirmLabel="Disconnect"
        loading={update.isPending}
        onConfirm={confirmDisconnect}
      />
    </>
  )
}

function Summary({ icon: Icon, label, value, tone }: { icon: typeof Plug; label: string; value: ReactNode; tone: string }) {
  return (
    <Card className="flex items-center gap-3 p-3.5">
      <span className={`hidden size-9 shrink-0 items-center justify-center rounded-lg sm:flex ${tone}`}><Icon className="size-4" /></span>
      <div className="min-w-0">
        <div className="text-lg font-bold leading-tight tabular-nums">{value}</div>
        <div className="text-xs leading-tight text-muted-foreground">{label}</div>
      </div>
    </Card>
  )
}

function AppCard({ def, row, onConnect, onConfigure, onDisconnect }: { def: IntegrationDef; row?: Integration; onConnect: () => void; onConfigure: () => void; onDisconnect: () => void }) {
  const status = statusOf(row)
  const live = status !== 'disconnected'
  return (
    <Card className={cn('flex h-full flex-col p-5 transition hover:shadow-lift', status === 'error' && 'border-danger/40')}>
      <div className="flex items-start gap-3">
        <AppTile def={def} size={44} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold">{def.name}</h3>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">{def.category}</Badge>
            <Badge variant="muted">{def.auth === 'oauth' ? 'OAuth' : 'API key'}</Badge>
          </div>
        </div>
        <StatusBadge status={status} label={status === 'disconnected' ? 'Not connected' : undefined} />
      </div>
      <p className="mt-3 flex-1 text-sm text-muted-foreground">{def.description}</p>

      {live && (
        <p className={cn('mt-3 flex items-center gap-1.5 text-xs', status === 'error' ? 'text-foreground' : 'text-muted-foreground')}>
          {status === 'error' ? <AlertTriangle className="size-3.5 text-danger" /> : <Clock className="size-3.5" />}
          {status === 'error' ? 'Sync paused — reconnect to resume' : row?.last_sync_at ? <span title={fmt.dateTime(row.last_sync_at)}>Synced {fmt.relative(row.last_sync_at)}</span> : 'Waiting for first sync'}
        </p>
      )}

      <div className="mt-4 flex items-center gap-2">
        {status === 'disconnected' ? (
          <Guarded>{(d) => <Button size="sm" disabled={d} onClick={onConnect}><Plug /> Connect</Button>}</Guarded>
        ) : (
          <>
            {status === 'error' && <Guarded>{(d) => <Button size="sm" disabled={d} onClick={onConnect}><RefreshCw /> Reconnect</Button>}</Guarded>}
            <Button size="sm" variant="outline" onClick={onConfigure}><Settings2 /> Configure</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon-sm" variant="ghost" className="ml-auto" aria-label={`More actions for ${def.name}`}><MoreHorizontal /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <Guarded className="block">{(d) => <DropdownMenuItem disabled={d} onSelect={onConnect}><RefreshCw /> Reconnect</DropdownMenuItem>}</Guarded>
                <DropdownMenuSeparator />
                <Guarded className="block">{(d) => <DropdownMenuItem destructive disabled={d} onSelect={onDisconnect}><Unplug /> Disconnect</DropdownMenuItem>}</Guarded>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>
    </Card>
  )
}
