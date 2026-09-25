import { PhoneCall, Radio } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { f, nowIso } from '@shared/db.ts'
import { useWorkspace } from '@/app/session'
import { EmptyState, ErrorState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Card, Skeleton } from '@/components/ui/primitives'
import { useInsert, useList, useRow, useUpdate } from '@/data/hooks'
import { FlowBuilder, type FlowGraph } from '@/features/ai-agents/flow'
import { permissionHint } from '@/lib/permissions'
import { useVoiceCatalogue } from '../flow/useVoiceCatalogue'
import { starterVoiceFlow } from '../lib'

/** Full-bleed call flow builder for one voice agent (/voice/agents/:agentId/flow). */
export function VoiceFlowPage() {
  const { agentId } = useParams()
  const { can } = useWorkspace()
  const agent = useRow('voice_agents', agentId)
  const flows = useList('voice_flows', { filters: [f.eq('voice_agent_id', agentId)], limit: 1 }, { enabled: !!agentId })
  const flow = flows.data?.[0]
  const catalogue = useVoiceCatalogue(flow?.nodes)
  const insert = useInsert('voice_flows')
  const update = useUpdate('voice_flows')

  if (agent.isLoading || flows.isLoading) {
    return (
      <div className="flex h-[calc(100dvh-4rem)] flex-col">
        <div className="flex items-center gap-3 border-b border-border/70 px-4 py-3"><Skeleton className="h-8 w-8" /><Skeleton className="h-5 w-56" /></div>
        <Skeleton className="m-4 flex-1 rounded-xl" />
      </div>
    )
  }
  if (agent.error || flows.error) return <div className="p-6"><ErrorState error={agent.error ?? flows.error} onRetry={() => { agent.refetch(); flows.refetch() }} /></div>
  if (!agent.data) {
    return (
      <div className="p-6">
        <Card><EmptyState icon={Radio} title="Voice agent not found" description="It may have been deleted, or it belongs to another workspace." action={<Button asChild variant="outline"><Link to="/voice/agents">Back to voice agents</Link></Button>} /></Card>
      </div>
    )
  }

  const a = agent.data
  const initial: FlowGraph = flow ? { nodes: flow.nodes, edges: flow.edges } : starterVoiceFlow(a.greeting)
  const canEdit = can('voice.manage')
  const save = (g: FlowGraph) =>
    flow
      ? update.mutateAsync({ id: flow.id, patch: { nodes: g.nodes, edges: g.edges, updated_at: nowIso() } })
      : insert.mutateAsync({ voice_agent_id: a.id, nodes: g.nodes, edges: g.edges, updated_at: nowIso() })

  return (
    <div className="h-[calc(100dvh-4rem)]">
      <FlowBuilder
        key={flow?.id ?? 'new'}
        catalogue={catalogue}
        initial={initial}
        title={a.name}
        subtitle={flow ? 'Call flow' : 'New call flow'}
        backTo={`/voice/agents/${a.id}?tab=flow`}
        onSave={save}
        canEdit={canEdit}
        readOnlyReason={canEdit ? undefined : permissionHint('voice.manage')}
        savedAt={flow?.updated_at ?? null}
        headerActions={({ dirty }) => (
          <Button variant="outline" size="sm" asChild>
            <Link to={`/voice/live?agent=${a.id}`} title={dirty ? 'Save first to test your latest changes' : undefined}><PhoneCall />Test call</Link>
          </Button>
        )}
      />
    </div>
  )
}
