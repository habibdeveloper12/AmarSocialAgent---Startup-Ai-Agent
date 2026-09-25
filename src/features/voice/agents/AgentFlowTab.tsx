import { AlertTriangle, CheckCircle2, GitBranch, Workflow } from 'lucide-react'
import { Link } from 'react-router-dom'
import { f } from '@shared/db.ts'
import type { VoiceAgent } from '@shared/types.ts'
import { EmptyState, SimpleStat } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Card, Skeleton } from '@/components/ui/primitives'
import { useList } from '@/data/hooks'
import { FlowPreview, validateFlow } from '@/features/ai-agents/flow'
import { fmt } from '@/lib/utils'
import { useVoiceCatalogue } from '../flow/useVoiceCatalogue'

export function AgentFlowTab({ agent }: { agent: VoiceAgent }) {
  const flows = useList('voice_flows', { filters: [f.eq('voice_agent_id', agent.id)] })
  const flow = flows.data?.[0]
  const catalogue = useVoiceCatalogue(flow?.nodes)
  const issues = flow ? validateFlow(catalogue, flow.nodes, flow.edges).filter((i) => i.level !== 'info') : []

  if (flows.isLoading) return <Skeleton className="h-[420px] w-full rounded-xl" />
  if (!flow) {
    return (
      <Card>
        <EmptyState icon={Workflow} title="No call flow yet" description="Without a flow the agent greets callers and talks freely using its knowledge. Build a flow to qualify, book, transfer and send SMS." action={<Button variant="gradient" asChild><Link to="flow"><GitBranch />Build a call flow</Link></Button>} />
      </Card>
    )
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-border/70 px-5 py-3">
          <div>
            <h3 className="text-[15px] font-semibold">Call flow</h3>
            <p className="text-xs text-muted-foreground">Updated {fmt.relative(flow.updated_at)}</p>
          </div>
          <Button size="sm" asChild><Link to="flow"><GitBranch />Open builder</Link></Button>
        </div>
        <Link to="flow" className="block h-[420px] bg-muted/30" aria-label="Open the call flow builder">
          <FlowPreview catalogue={catalogue} nodes={flow.nodes} edges={flow.edges} />
        </Link>
      </Card>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <SimpleStat label="Steps" value={flow.nodes.length} />
          <SimpleStat label="Connections" value={flow.edges.length} />
        </div>
        <Card className="p-4">
          {issues.length ? (
            <>
              <p className="flex items-center gap-2 text-sm font-semibold"><AlertTriangle className="size-4 text-warning" aria-hidden />{issues.length} thing{issues.length === 1 ? '' : 's'} to fix</p>
              <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">
                {issues.slice(0, 4).map((i, idx) => <li key={idx}>• {i.message}</li>)}
              </ul>
            </>
          ) : (
            <p className="flex items-center gap-2 text-sm font-semibold"><CheckCircle2 className="size-4 text-success" aria-hidden />Flow looks good</p>
          )}
        </Card>
        <Card className="p-4 text-sm">
          <p className="font-semibold">How calls run</p>
          <p className="mt-1 text-xs text-muted-foreground">Every call starts at the greeting and follows the arrows. AI conversation steps talk freely using the knowledge base until their goal is reached, then move on. Transfers ring your team with a private whisper first.</p>
        </Card>
      </div>
    </div>
  )
}
