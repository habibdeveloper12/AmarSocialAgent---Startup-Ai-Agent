import { ArrowLeft, GitBranch, Pause, Play, Radio } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { f } from '@shared/db.ts'
import { useWorkspace } from '@/app/session'
import { EmptyState, ErrorState, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { UnderlineTabs } from '@/components/ui/form-controls'
import { Tooltip } from '@/components/ui/overlays'
import { Card, Skeleton } from '@/components/ui/primitives'
import { useList, useRow, useUpdate } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { fmt } from '@/lib/utils'
import { voiceById } from '../lib'
import { SimulateCallButton, VoiceAvatar } from '../parts'
import { AgentCallsTab } from './AgentCallsTab'
import { AgentFlowTab } from './AgentFlowTab'
import { KnowledgeUseCasesTab } from './KnowledgeUseCasesTab'
import { VoiceSettingsTab } from './VoiceSettingsTab'

const TABS = ['settings', 'knowledge', 'flow', 'calls'] as const
type Tab = (typeof TABS)[number]

export function VoiceAgentDetail() {
  const { agentId } = useParams()
  const { can } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.includes(params.get('tab') as Tab) ? params.get('tab') : 'settings') as Tab
  const agent = useRow('voice_agents', agentId)
  const calls = useList('calls', { filters: [f.eq('voice_agent_id', agentId)], order: [{ column: 'started_at', ascending: false }] }, { enabled: !!agentId })
  const numbers = useList('phone_numbers', { filters: [f.eq('voice_agent_id', agentId)] }, { enabled: !!agentId })
  const update = useUpdate('voice_agents')
  const canManage = can('voice.manage')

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
    return <Card><EmptyState icon={Radio} title="Voice agent not found" description="It may have been deleted, or it belongs to another workspace." action={<Button asChild variant="outline"><Link to="/voice/agents">Back to voice agents</Link></Button>} /></Card>
  }
  const a = agent.data
  const voice = voiceById(a.voice_id)
  const setTab = (t: string) => setParams((p) => { p.set('tab', t); return p }, { replace: true })

  return (
    <>
      <Link to="/voice/agents" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />All voice agents</Link>
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <VoiceAvatar size={56} active={a.status === 'active'} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-2xl font-bold tracking-tight">{a.name}</h1>
              <StatusBadge status={a.status} />
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {voice?.name ?? 'Custom voice'} · {a.accent} {a.language} · {fmt.number(calls.data?.length ?? 0)} calls · {numbers.data?.length ?? 0} number{numbers.data?.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <SimulateCallButton voiceAgentId={a.id} />
          <Button variant="outline" asChild><Link to="flow"><GitBranch />Call flow</Link></Button>
          <Tooltip content={canManage ? null : permissionHint('voice.manage')}>
            <span>
              {a.status === 'active' ? (
                <Button variant="outline" disabled={!canManage} loading={update.isPending} onClick={() => update.mutate({ id: a.id, patch: { status: 'paused' } })}><Pause />Pause</Button>
              ) : (
                <Button variant="gradient" disabled={!canManage} loading={update.isPending} onClick={() => update.mutate({ id: a.id, patch: { status: 'active' } })}><Play />Activate</Button>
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
          { value: 'settings', label: 'Voice & behaviour' },
          { value: 'knowledge', label: 'Knowledge & use cases' },
          { value: 'flow', label: 'Call flow' },
          { value: 'calls', label: 'Calls', count: calls.data?.length },
        ]}
      />

      {tab === 'settings' && <VoiceSettingsTab agent={a} />}
      {tab === 'knowledge' && <KnowledgeUseCasesTab agent={a} numbers={numbers.data ?? []} />}
      {tab === 'flow' && <AgentFlowTab agent={a} />}
      {tab === 'calls' && <AgentCallsTab calls={calls.data} loading={calls.isLoading} agentId={a.id} />}
    </>
  )
}
