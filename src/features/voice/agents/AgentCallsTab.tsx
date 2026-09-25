import { PhoneCall } from 'lucide-react'
import type { Call } from '@shared/types.ts'
import { EmptyState, ListSkeleton } from '@/components/common'
import { Card } from '@/components/ui/primitives'
import { CallTable } from '../calls/CallTable'
import { useContacts } from '../hooks'
import { SimulateCallButton } from '../parts'

export function AgentCallsTab({ calls, loading, agentId }: { calls: Call[] | undefined; loading: boolean; agentId: string }) {
  const contacts = useContacts()
  if (loading) return <Card className="p-5"><ListSkeleton rows={6} /></Card>
  if (!calls?.length) {
    return <Card><EmptyState icon={PhoneCall} title="No calls yet" description="Calls this agent answers or places will show here with recordings and transcripts." action={<SimulateCallButton voiceAgentId={agentId} variant="gradient" />} /></Card>
  }
  return <CallTable calls={calls} contacts={contacts} hideAgent />
}
