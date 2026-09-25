import { motion } from 'framer-motion'
import { Bot, Copy, GitBranch, MessagesSquare, MoreHorizontal, Pause, Play, Plus, Sparkles, Target, ThumbsUp, Trash2, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { AiAgent, Channel } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { ChannelIcon } from '@/components/channel'
import { CardGridSkeleton, EmptyState, ErrorState, KpiCard, PageHeader, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Tooltip } from '@/components/ui/overlays'
import { Card } from '@/components/ui/primitives'
import { useList } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { fmt, sum } from '@/lib/utils'
import { CreateAgentDialog } from './CreateAgentDialog'
import { AgentAvatar, ConfirmDialog } from './parts'
import { useAgentActions } from './useAgentActions'

export function AgentList() {
  const { can } = useWorkspace()
  const agents = useList('ai_agents', { order: [{ column: 'created_at', ascending: true }] })
  const channels = useList('channels')
  const [creating, setCreating] = useState(false)
  const actions = useAgentActions()
  const [deleting, setDeleting] = useState<AiAgent | null>(null)
  const canManage = can('ai.manage')
  const list = agents.data ?? []
  const active = list.filter((a) => a.status === 'active')

  const createBtn = (
    <Tooltip content={canManage ? null : permissionHint('ai.manage')}>
      <span>
        <Button variant="gradient" onClick={() => setCreating(true)} disabled={!canManage}>
          <Plus /> Create agent
        </Button>
      </span>
    </Tooltip>
  )

  return (
    <>
      <PageHeader title="AI Sales Agents" description="Chatbots that answer questions from your knowledge base, qualify leads, book meetings and hand off to your team at the right moment." actions={createBtn} />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Conversations handled" icon={MessagesSquare} loading={agents.isLoading} value={fmt.number(sum(list, (a) => a.stats.conversations))} hint={`${active.length} of ${list.length} agents live`} />
        <KpiCard label="Avg. resolution rate" icon={ThumbsUp} loading={agents.isLoading} value={list.length ? fmt.percent(sum(list, (a) => a.stats.resolution_rate) / list.length, 0) : '—'} hint="Resolved without a human" />
        <KpiCard label="Avg. handoff rate" icon={UsersRound} loading={agents.isLoading} value={list.length ? fmt.percent(sum(list, (a) => a.stats.handoff_rate) / list.length, 0) : '—'} hint="Passed to your team" />
        <KpiCard label="Qualified leads" icon={Target} loading={agents.isLoading} value={fmt.number(sum(list, (a) => a.stats.qualified_leads))} hint="Met the qualification score" />
      </div>

      {agents.isLoading ? (
        <CardGridSkeleton count={3} />
      ) : agents.error ? (
        <ErrorState error={agents.error} onRetry={() => agents.refetch()} />
      ) : !list.length ? (
        <Card>
          <EmptyState icon={Bot} title="No AI agents yet" description="Create your first agent to answer enquiries 24/7, qualify leads and book appointments on every messaging channel." action={createBtn} />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((a, i) => (
            <AgentCard key={a.id} agent={a} index={i} channels={channels.data ?? []} canManage={canManage} busy={actions.busy === a.id} onDuplicate={() => actions.duplicate(a)} onDelete={() => setDeleting(a)} onStatus={(s) => actions.setStatus(a, s)} />
          ))}
          {canManage && (
            <motion.button
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: list.length * 0.05 }}
              onClick={() => setCreating(true)}
              className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-border text-muted-foreground transition hover:border-primary hover:bg-primary-soft/40 hover:text-foreground"
            >
              <span className="flex size-12 items-center justify-center rounded-2xl bg-primary-soft text-foreground"><Sparkles className="size-5" /></span>
              <span className="text-sm font-semibold">Create another agent</span>
              <span className="max-w-[220px] text-center text-xs">Different agents for different channels, services or languages.</span>
            </motion.button>
          )}
        </div>
      )}

      <CreateAgentDialog open={creating} onOpenChange={setCreating} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name ?? 'agent'}?`}
        description="The agent, its flow and all of its knowledge base items will be permanently deleted. Conversations it handled stay in the inbox."
        confirmLabel="Delete agent"
        destructive
        loading={!!deleting && actions.busy === deleting.id}
        onConfirm={async () => { if (deleting) { await actions.remove(deleting); setDeleting(null) } }}
      />
    </>
  )
}

function AgentCard({ agent: a, index, channels, canManage, busy, onDuplicate, onDelete, onStatus }: { agent: AiAgent; index: number; channels: Channel[]; canManage: boolean; busy: boolean; onDuplicate: () => void; onDelete: () => void; onStatus: (s: AiAgent['status']) => void }) {
  const navigate = useNavigate()
  const mine = channels.filter((c) => a.channel_ids.includes(c.id))
  const stats: { label: string; value: string }[] = [
    { label: 'Conversations', value: fmt.compact(a.stats.conversations) },
    { label: 'Resolution', value: a.stats.conversations ? fmt.percent(a.stats.resolution_rate, 0) : '—' },
    { label: 'Handoff', value: a.stats.conversations ? fmt.percent(a.stats.handoff_rate, 0) : '—' },
    { label: 'CSAT', value: a.stats.csat ? `${a.stats.csat.toFixed(1)}/5` : '—' },
    { label: 'Qualified', value: fmt.number(a.stats.qualified_leads) },
  ]
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }}>
      <Card className="group flex h-full flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-lift">
        <div className="flex items-start gap-3">
          <AgentAvatar emoji={a.avatar} active={a.status === 'active'} />
          <div className="min-w-0 flex-1">
            <Link to={a.id} className="block truncate text-[15px] font-semibold hover:underline">{a.name}</Link>
            <p className="truncate text-xs text-muted-foreground">{a.personality}</p>
            <div className="mt-1.5 flex items-center gap-2">
              <StatusBadge status={a.status} />
              <span className="text-[11px] text-muted-foreground">{a.language}</span>
            </div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${a.name}`} disabled={busy}><MoreHorizontal /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => navigate(`${a.id}/flow`)}><GitBranch />Open flow builder</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate(`${a.id}?tab=playground`)}><MessagesSquare />Test in playground</DropdownMenuItem>
              <DropdownMenuSeparator />
              {a.status === 'active' ? (
                <DropdownMenuItem disabled={!canManage} onSelect={() => onStatus('paused')}><Pause />Pause agent</DropdownMenuItem>
              ) : (
                <DropdownMenuItem disabled={!canManage} onSelect={() => onStatus('active')}><Play />Activate agent</DropdownMenuItem>
              )}
              <DropdownMenuItem disabled={!canManage} onSelect={onDuplicate}><Copy />Duplicate</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive disabled={!canManage} onSelect={onDelete}><Trash2 />Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="mt-4 flex min-h-7 flex-wrap items-center gap-1.5">
          {mine.length ? (
            <>
              {mine.slice(0, 6).map((c) => (
                <Tooltip key={c.id} content={`${c.name} (${c.handle})`}>
                  <span><ChannelIcon type={c.type} size={24} rounded="full" /></span>
                </Tooltip>
              ))}
              <span className="ml-1 text-xs text-muted-foreground">{mine.length} channel{mine.length === 1 ? '' : 's'}</span>
            </>
          ) : (
            <span className="text-xs text-muted-foreground">Not assigned to any channel yet</span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-5 gap-1 rounded-xl bg-muted/60 p-2">
          {stats.map((s) => (
            <div key={s.label} className="min-w-0 text-center">
              <div className="truncate text-sm font-semibold tabular-nums">{s.value}</div>
              <div className="truncate text-[10px] text-muted-foreground">{s.label}</div>
            </div>
          ))}
        </div>

        <div className="mt-auto flex items-center gap-2 pt-4">
          <Button variant="outline" size="sm" className="flex-1" asChild><Link to={a.id}>Manage</Link></Button>
          <Button variant="soft" size="sm" className="flex-1" asChild><Link to={`${a.id}/flow`}><GitBranch />Flow</Link></Button>
          {a.status === 'active' ? (
            <Tooltip content={canManage ? 'Pause agent' : permissionHint('ai.manage')}>
              <span><Button variant="ghost" size="icon-sm" aria-label="Pause agent" disabled={!canManage || busy} onClick={() => onStatus('paused')}><Pause /></Button></span>
            </Tooltip>
          ) : (
            <Tooltip content={canManage ? 'Activate agent' : permissionHint('ai.manage')}>
              <span><Button variant="ghost" size="icon-sm" aria-label="Activate agent" disabled={!canManage || busy} onClick={() => onStatus('active')}><Play /></Button></span>
            </Tooltip>
          )}
        </div>
      </Card>
    </motion.div>
  )
}
