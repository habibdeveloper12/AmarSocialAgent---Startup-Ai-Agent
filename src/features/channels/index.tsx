import { useQueryClient } from '@tanstack/react-query'
import { AnimatePresence } from 'framer-motion'
import { AlertTriangle, CheckCircle2, LayoutGrid, Plug, Search, ShieldAlert, Users } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { CHANNEL_TYPES, CHANNELS, type ChannelType } from '@shared/channels.ts'
import type { Channel } from '@shared/types.ts'
import { CardGridSkeleton, EmptyState, ErrorState, PageHeader } from '@/components/common'
import { Button } from '@/components/ui/button'
import { UnderlineTabs } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Card, Input } from '@/components/ui/primitives'
import { useList, useUpdate } from '@/data/hooks'
import { useWorkspace } from '@/app/session'
import { permissionHint } from '@/lib/permissions'
import { fmt } from '@/lib/utils'
import { ChannelSettingsSheet } from './ChannelSettingsSheet'
import { ChannelTypeCard, type ChannelActions } from './ChannelTypeCard'
import { ConnectDialog } from './ConnectDialog'
import { MetaCallback } from './MetaCallback'
import { META_ENABLED } from './metaLogin'
import { effectiveHealth } from './channelUtils'

type Filter = 'all' | 'connected' | 'attention' | 'available'

function SummaryStat({ icon: Icon, label, value, tone }: { icon: typeof Plug; label: string; value: ReactNode; tone: string }) {
  return (
    <Card className="flex items-center gap-3 p-3.5">
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon className="size-4" /></span>
      <div className="min-w-0">
        <div className="text-lg font-bold leading-tight tabular-nums">{value}</div>
        <div className="truncate text-xs text-muted-foreground">{label}</div>
      </div>
    </Card>
  )
}

export default function Channels() {
  const { pathname } = useLocation()
  if (pathname.startsWith('/channels/callback')) return <MetaCallback />
  return <ChannelsPage />
}

function ChannelsPage() {
  const { can, backend } = useWorkspace()
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const filter = (params.get('filter') as Filter) || 'all'
  const [query, setQuery] = useState('')
  const channelsQ = useList('channels', { order: [{ column: 'created_at', ascending: true }] })
  const agentsQ = useList('ai_agents', { order: [{ column: 'created_at', ascending: true }] })
  const update = useUpdate('channels')

  const [connectType, setConnectType] = useState<ChannelType | null>(null)
  const [reconnecting, setReconnecting] = useState<Channel | null>(null)
  const [connectOpen, setConnectOpen] = useState(false)
  const [settingsId, setSettingsId] = useState<string | null>(null)
  const [disconnecting, setDisconnecting] = useState<Channel | null>(null)

  const channels = useMemo(() => channelsQ.data ?? [], [channelsQ.data])
  const byType = useMemo(() => {
    const m = new Map<ChannelType, Channel[]>()
    for (const t of CHANNEL_TYPES) m.set(t, [])
    for (const c of channels) m.get(c.type)?.push(c)
    return m
  }, [channels])

  const stats = useMemo(() => {
    const live = channels.filter((c) => c.status !== 'disconnected')
    const attention = channels.filter((c) => ['expiring', 'error'].includes(effectiveHealth(c)))
    return {
      connected: live.length,
      attention: attention.length,
      available: CHANNEL_TYPES.filter((t) => !(byType.get(t) ?? []).some((c) => c.status !== 'disconnected')).length,
      followers: live.reduce((s, c) => s + c.followers, 0),
    }
  }, [channels, byType])

  const rank = (t: ChannelType) => {
    const list = byType.get(t) ?? []
    if (list.some((c) => ['expiring', 'error'].includes(effectiveHealth(c)))) return 0
    if (list.some((c) => c.status !== 'disconnected')) return 1
    return 2
  }
  const types = CHANNEL_TYPES.filter((t) => {
    const list = byType.get(t) ?? []
    const live = list.filter((c) => c.status !== 'disconnected')
    const q = query.trim().toLowerCase()
    if (q && !CHANNELS[t].label.toLowerCase().includes(q) && !list.some((c) => `${c.name} ${c.handle}`.toLowerCase().includes(q))) return false
    if (filter === 'connected') return live.length > 0
    if (filter === 'attention') return list.some((c) => ['expiring', 'error'].includes(effectiveHealth(c)))
    if (filter === 'available') return live.length === 0
    return true
  }).sort((a, b) => rank(a) - rank(b))

  const actions: ChannelActions = {
    connect: (type) => { setReconnecting(null); setConnectType(type); setConnectOpen(true) },
    reconnect: (ch) => { setReconnecting(ch); setConnectType(ch.type); setConnectOpen(true) },
    disconnect: (ch) => setDisconnecting(ch),
    settings: (ch) => setSettingsId(ch.id),
    sync: META_ENABLED
      ? (ch) => {
          const job = backend.invoke<{ results: { conversations: number; messages: number; posts: number; comments: number; errors: string[] }[] }>('meta-connect', { step: 'sync', channelId: ch.id, workspaceId: ch.workspace_id })
          toast.promise(job, {
            loading: `Importing from ${ch.name}…`,
            success: (r) => {
              qc.invalidateQueries()
              const t = r.results.reduce((a, x) => ({ c: a.c + x.conversations, m: a.m + x.messages, p: a.p + x.posts, k: a.k + x.comments }), { c: 0, m: 0, p: 0, k: 0 })
              const missing = r.results.some((x) => x.errors.some((e) => e.includes('pages_read_user_content')))
              return `Imported ${t.c} conversations, ${t.m} messages, ${t.p} posts and ${t.k} comments${missing ? ' — posts need the pages_read_user_content permission' : ''}`
            },
            error: (e) => (e instanceof Error ? e.message : 'Import failed'),
          })
        }
      : undefined,
  }

  const confirmDisconnect = () => {
    if (!disconnecting) return
    const ch = disconnecting
    update.mutate(
      { id: ch.id, patch: { status: 'disconnected', error_message: null, token_expires_at: null } },
      { onSuccess: () => { toast.success(`${ch.name} disconnected`); setDisconnecting(null) } },
    )
  }

  const settingsChannel = channels.find((c) => c.id === settingsId) ?? null
  const setFilter = (v: string) => setParams((p) => { if (v === 'all') p.delete('filter'); else p.set('filter', v); return p }, { replace: true })

  return (
    <>
      <PageHeader
        title="Channels"
        description="Connect social, messaging and review channels. Everything connected here flows into the inbox, publisher and analytics."
        actions={
          !can('channels.manage') ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1.5 text-xs text-muted-foreground"><ShieldAlert className="size-3.5" /> View only · {permissionHint('channels.manage')}</span>
          ) : undefined
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryStat icon={CheckCircle2} label="Connected accounts" value={channelsQ.isLoading ? '—' : stats.connected} tone="bg-success-soft text-[#1f6e4a] dark:text-[#7fd8ad]" />
        <SummaryStat icon={AlertTriangle} label="Need attention" value={channelsQ.isLoading ? '—' : stats.attention} tone={stats.attention ? 'bg-warning-soft text-[#7a5500] dark:text-[#f5cf6e]' : 'bg-muted text-muted-foreground'} />
        <SummaryStat icon={Plug} label="Available to connect" value={channelsQ.isLoading ? '—' : stats.available} tone="bg-accent-soft text-foreground" />
        <SummaryStat icon={Users} label="Total followers" value={channelsQ.isLoading ? '—' : fmt.compact(stats.followers)} tone="bg-primary-soft text-foreground" />
      </div>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <UnderlineTabs
          value={filter}
          onChange={setFilter}
          className="sm:flex-1"
          tabs={[
            { value: 'all', label: 'All', count: CHANNEL_TYPES.length },
            { value: 'connected', label: 'Connected', count: stats.connected },
            { value: 'attention', label: 'Needs attention', count: stats.attention },
            { value: 'available', label: 'Available', count: stats.available },
          ]}
        />
        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search channels" className="pl-9" aria-label="Search channels" />
        </div>
      </div>

      {channelsQ.error ? (
        <ErrorState error={channelsQ.error} onRetry={() => channelsQ.refetch()} />
      ) : channelsQ.isLoading ? (
        <CardGridSkeleton count={9} />
      ) : types.length === 0 ? (
        <EmptyState
          icon={filter === 'attention' ? CheckCircle2 : LayoutGrid}
          title={filter === 'attention' ? 'All channels are healthy' : 'No channels match'}
          description={filter === 'attention' ? 'No expiring tokens or connection errors. We’ll flag anything that needs a reconnect here.' : 'Try a different search or filter.'}
          action={<Button variant="outline" onClick={() => { setQuery(''); setFilter('all') }}>Show all channels</Button>}
        />
      ) : (
        <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {types.map((t, i) => <ChannelTypeCard key={t} type={t} index={i} accounts={byType.get(t) ?? []} agents={agentsQ.data} actions={actions} />)}
          </AnimatePresence>
        </div>
      )}

      <ConnectDialog type={connectType} channel={reconnecting} open={connectOpen} onOpenChange={setConnectOpen} />

      <ChannelSettingsSheet channel={settingsChannel} agents={agentsQ.data} open={!!settingsId} onOpenChange={(v) => !v && setSettingsId(null)} readOnly={!can('channels.manage')} />

      <Dialog open={!!disconnecting} onOpenChange={(v) => !v && setDisconnecting(null)}>
        <DialogContent size="sm" title={`Disconnect ${disconnecting?.name ?? ''}?`} description={disconnecting ? CHANNELS[disconnecting.type].label : undefined}>
          <DialogBody>
            <p className="text-sm text-muted-foreground">
              We’ll stop syncing messages, comments and metrics for this account and pause any scheduled posts to it. Existing conversations and history are kept. You can reconnect at any time.
            </p>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDisconnecting(null)}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDisconnect} loading={update.isPending}>Disconnect</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
