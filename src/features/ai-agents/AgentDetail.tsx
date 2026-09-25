import { ArrowLeft, Bot, GitBranch, Pause, Play } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useWorkspace } from '@/app/session'
import { EmptyState, ErrorState, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { UnderlineTabs } from '@/components/ui/form-controls'
import { Tooltip } from '@/components/ui/overlays'
import { Card, Skeleton } from '@/components/ui/primitives'
import { f } from '@shared/db.ts'
import { useList, useRow } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { fmt } from '@/lib/utils'
import { AgentAvatar } from './parts'
import { ChannelsTab } from './tabs/ChannelsTab'
import { FlowTab } from './tabs/FlowTab'
import { HandoffTab } from './tabs/HandoffTab'
import { KnowledgeTab } from './tabs/KnowledgeTab'
import { LogsTab } from './tabs/LogsTab'
import { PlaygroundTab } from './tabs/PlaygroundTab'
import { QualificationTab } from './tabs/QualificationTab'
import { SettingsTab } from './tabs/SettingsTab'
import { useAgentActions } from './useAgentActions'

const TABS = ['settings', 'knowledge', 'flow', 'handoff', 'qualification', 'channels', 'playground', 'logs'] as const
type Tab = (typeof TABS)[number]

export function AgentDetail() {
  const { agentId } = useParams()
  const { can } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.includes(params.get('tab') as Tab) ? params.get('tab') : 'settings') as Tab
  const agent = useRow('ai_agents', agentId)
  const knowledge = useList('knowledge_items', { filters: [f.eq('agent_id', agentId)] }, { enabled: !!agentId })
  const logs = useList('ai_logs', { filters: [f.eq('agent_id', agentId)], order: [{ column: 'created_at', ascending: false }] }, { enabled: !!agentId })
  const { setStatus } = useAgentActions()
  const canManage = can('ai.manage')

  if (agent.isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4"><Skeleton className="size-14 rounded-2xl" /><div className="space-y-2"><Skeleton className="h-6 w-56" /><Skeleton className="h-4 w-40" /></div></div>
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    )
  }
  if (agent.error) return <ErrorState error={agent.error} onRetry={() => agent.refetch()} />
  if (!agent.data) {
    return (
      <Card><EmptyState icon={Bot} title="Agent not found" description="It may have been deleted, or it belongs to another workspace." action={<Button asChild variant="outline"><Link to="/ai-agents">Back to agents</Link></Button>} /></Card>
    )
  }
  const a = agent.data
  const setTab = (t: string) => setParams((p) => { p.set('tab', t); return p }, { replace: true })

  return (
    <>
      <Link to="/ai-agents" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />All agents</Link>
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <AgentAvatar emoji={a.avatar} size={56} active={a.status === 'active'} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-2xl font-bold tracking-tight">{a.name}</h1>
              <StatusBadge status={a.status} />
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {fmt.number(a.stats.conversations)} conversations · {knowledge.data?.length ?? '…'} knowledge items · {a.last_trained_at ? `trained ${fmt.relative(a.last_trained_at)}` : 'never trained'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild><Link to="flow"><GitBranch />Flow builder</Link></Button>
          <Tooltip content={canManage ? null : permissionHint('ai.manage')}>
            <span>
              {a.status === 'active' ? (
                <Button variant="outline" disabled={!canManage} onClick={() => setStatus(a, 'paused')}><Pause />Pause</Button>
              ) : (
                <Button variant="gradient" disabled={!canManage} onClick={() => setStatus(a, 'active')}><Play />Activate</Button>
              )}
            </span>
          </Tooltip>
        </div>
      </div>

      <UnderlineTabs
        className="mb-6"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'settings', label: 'Settings' },
          { value: 'knowledge', label: 'Knowledge base', count: knowledge.data?.length },
          { value: 'flow', label: 'Flow' },
          { value: 'handoff', label: 'Handoff rules' },
          { value: 'qualification', label: 'Qualification' },
          { value: 'channels', label: 'Channels', count: a.channel_ids.length },
          { value: 'playground', label: 'Playground' },
          { value: 'logs', label: 'Conversation logs', count: logs.data?.length },
        ]}
      />

      {tab === 'settings' && <SettingsTab agent={a} />}
      {tab === 'knowledge' && <KnowledgeTab agent={a} items={knowledge.data} loading={knowledge.isLoading} />}
      {tab === 'flow' && <FlowTab agent={a} />}
      {tab === 'handoff' && <HandoffTab agent={a} />}
      {tab === 'qualification' && <QualificationTab agent={a} />}
      {tab === 'channels' && <ChannelsTab agent={a} />}
      {tab === 'playground' && <PlaygroundTab agent={a} knowledge={knowledge.data ?? []} />}
      {tab === 'logs' && <LogsTab agent={a} logs={logs.data} loading={logs.isLoading} knowledge={knowledge.data ?? []} />}
    </>
  )
}
