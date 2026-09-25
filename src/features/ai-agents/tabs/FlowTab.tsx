import { AlertTriangle, CheckCircle2, GitBranch, MessagesSquare, Workflow } from 'lucide-react'
import { Link } from 'react-router-dom'
import { f } from '@shared/db.ts'
import type { AiAgent } from '@shared/types.ts'
import { EmptyState, SimpleStat } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Card, Skeleton } from '@/components/ui/primitives'
import { useList } from '@/data/hooks'
import { fmt } from '@/lib/utils'
import { FlowPreview, validateFlow } from '../flow'
import { useSalesCatalogue } from '../flow/useSalesCatalogue'

export function FlowTab({ agent }: { agent: AiAgent }) {
  const flows = useList('ai_flows', { filters: [f.eq('agent_id', agent.id)] })
  const catalogue = useSalesCatalogue()
  const flow = flows.data?.[0]
  const issues = flow ? validateFlow(catalogue, flow.nodes, flow.edges).filter((i) => i.level !== 'info') : []

  if (flows.isLoading) return <Skeleton className="h-[420px] w-full rounded-xl" />
  if (!flow) {
    return (
      <Card>
        <EmptyState icon={Workflow} title="No flow yet" description="Without a flow, every message goes straight to an AI answer. Build a flow to greet, qualify and route contacts." action={<Button variant="gradient" asChild><Link to="flow"><GitBranch />Build a flow</Link></Button>} />
      </Card>
    )
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-border/70 px-5 py-3">
          <div>
            <h3 className="text-[15px] font-semibold">{flow.name}</h3>
            <p className="text-xs text-muted-foreground">Updated {fmt.relative(flow.updated_at)}</p>
          </div>
          <Button size="sm" asChild><Link to="flow"><GitBranch />Open builder</Link></Button>
        </div>
        <Link to="flow" className="block h-[420px] bg-muted/30" aria-label="Open the flow builder">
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
              <p className="flex items-center gap-2 text-sm font-semibold"><AlertTriangle className="size-4 text-[#7a5500] dark:text-[#f5cf6e]" />{issues.length} thing{issues.length === 1 ? '' : 's'} to fix</p>
              <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">
                {issues.slice(0, 4).map((i, idx) => <li key={idx}>• {i.message}</li>)}
              </ul>
            </>
          ) : (
            <p className="flex items-center gap-2 text-sm font-semibold"><CheckCircle2 className="size-4 text-success" />Flow looks good</p>
          )}
        </Card>
        <Card className="p-4 text-sm">
          <p className="font-semibold">How the flow runs</p>
          <p className="mt-1 text-muted-foreground">Each new message continues from where the conversation paused — a question, quick replies or an AI answer. Conditions branch on keywords or lead score; handoff steps notify your team.</p>
          <Button variant="outline" size="sm" className="mt-3 w-full" asChild><Link to="?tab=playground"><MessagesSquare />Test in playground</Link></Button>
        </Card>
      </div>
    </div>
  )
}
