import { Bot, MessagesSquare } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { f, nowIso } from '@shared/db.ts'
import { useWorkspace } from '@/app/session'
import { EmptyState, ErrorState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Card, Skeleton } from '@/components/ui/primitives'
import { useInsert, useList, useRow, useUpdate } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { FlowBuilder, type FlowGraph } from './flow'
import { useSalesCatalogue } from './flow/useSalesCatalogue'
import { starterFlow } from './lib'

/** Full-bleed flow builder for one AI sales agent (/ai-agents/:agentId/flow). */
export function AgentFlowPage() {
  const { agentId } = useParams()
  const { can } = useWorkspace()
  const agent = useRow('ai_agents', agentId)
  const flows = useList('ai_flows', { filters: [f.eq('agent_id', agentId)], limit: 1 }, { enabled: !!agentId })
  const catalogue = useSalesCatalogue()
  const insert = useInsert('ai_flows')
  const update = useUpdate('ai_flows')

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
        <Card><EmptyState icon={Bot} title="Agent not found" description="It may have been deleted, or it belongs to another workspace." action={<Button asChild variant="outline"><Link to="/ai-agents">Back to agents</Link></Button>} /></Card>
      </div>
    )
  }

  const a = agent.data
  const flow = flows.data?.[0]
  const initial: FlowGraph = flow ? { nodes: flow.nodes, edges: flow.edges } : starterFlow('blank', a.greeting, '')
  const canEdit = can('ai.manage')

  const save = (g: FlowGraph) =>
    flow
      ? update.mutateAsync({ id: flow.id, patch: { nodes: g.nodes, edges: g.edges, updated_at: nowIso() } })
      : insert.mutateAsync({ agent_id: a.id, name: 'Main flow', nodes: g.nodes, edges: g.edges, updated_at: nowIso() })

  return (
    <div className="h-[calc(100dvh-4rem)]">
      <FlowBuilder
        key={flow?.id ?? 'new'}
        catalogue={catalogue}
        initial={initial}
        title={`${a.avatar} ${a.name}`}
        subtitle={flow?.name ?? 'New flow'}
        backTo={`/ai-agents/${a.id}?tab=flow`}
        onSave={save}
        canEdit={canEdit}
        readOnlyReason={canEdit ? undefined : permissionHint('ai.manage')}
        savedAt={flow?.updated_at ?? null}
        headerActions={({ dirty }) => (
          <Button variant="outline" size="sm" asChild>
            <Link to={`/ai-agents/${a.id}?tab=playground`} title={dirty ? 'Save first to test your latest changes' : undefined}><MessagesSquare />Test</Link>
          </Button>
        )}
      />
    </div>
  )
}
