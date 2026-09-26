import { Headphones, PhoneCall, Radio } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { Call } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { CardGridSkeleton, EmptyState, SimpleStat } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/form-controls'
import { Tooltip } from '@/components/ui/overlays'
import { Card } from '@/components/ui/primitives'
import { useInvoke, useList } from '@/data/hooks'
import { DEMO_TOOLS } from '@/data/backend'
import { permissionHint } from '@/lib/permissions'
import { VoiceShell } from '../VoiceShell'
import { LiveCallCard, type LiveCall } from './LiveCallCard'

/** Simulated live call monitoring: replays call transcripts line by line as if in progress. */
export function LiveMonitor() {
  const { can } = useWorkspace()
  const [params] = useSearchParams()
  const calls = useList('calls', { order: [{ column: 'started_at', ascending: false }], limit: 40 })
  const agents = useList('voice_agents')
  const sim = useInvoke<Call>('voice', { invalidate: ['calls', 'notifications'] })
  const [agentId, setAgentId] = useState(params.get('agent') ?? 'any')
  const [live, setLive] = useState<LiveCall[]>([])
  const seeded = useRef(false)
  const canCall = can('voice.call')

  // Start with two "in-progress" calls replayed from recent history.
  useEffect(() => {
    if (seeded.current || !calls.data) return
    seeded.current = true
    const pool = calls.data.filter((c) => c.transcript.length >= 4 && c.status === 'completed').slice(0, 2)
    const now = Date.now()
    setLive(pool.map((c, i) => ({ key: `seed-${c.id}`, call: c, startedAt: now - (i === 0 ? 14000 : 4000) })))
  }, [calls.data])

  const startSim = () =>
    sim.mutate(
      { action: 'simulate-call', voiceAgentId: agentId === 'any' ? undefined : agentId },
      { onSuccess: (c: Call) => setLive((l) => [{ key: `sim-${c.id}`, call: c, startedAt: Date.now(), fresh: true }, ...l]) },
    )

  const activeCount = live.filter((l) => !l.done).length

  return (
    <VoiceShell
      title="Live calls"
      description="Watch AI calls as they happen, listen in, whisper to the agent or take over."
      actions={
        DEMO_TOOLS && <div className="flex flex-wrap items-center gap-2">
          <Select aria-label="Voice agent for simulated call" value={agentId} onValueChange={setAgentId} className="w-48" options={[{ value: 'any', label: 'Any voice agent' }, ...(agents.data ?? []).map((a) => ({ value: a.id, label: a.name }))]} />
          <Tooltip content={canCall ? 'Start a simulated AI call and watch it live' : permissionHint('voice.call')}>
            <span><Button variant="gradient" disabled={!canCall} loading={sim.isPending} onClick={startSim}><PhoneCall />Simulate call</Button></span>
          </Tooltip>
        </div>
      }
    >
      <div className="mb-6 grid grid-cols-3 gap-3 sm:max-w-lg">
        <SimpleStat label="Live now" value={<span className="inline-flex items-center gap-2">{activeCount > 0 && <span className="size-2 animate-pulse rounded-full bg-danger" aria-hidden />}{activeCount}</span>} />
        <SimpleStat label="In queue" value={0} />
        <SimpleStat label="Longest wait" value="0s" />
      </div>

      {calls.isLoading ? (
        <CardGridSkeleton count={2} />
      ) : !live.length ? (
        <Card>
          <EmptyState icon={Radio} title="No calls in progress" description={DEMO_TOOLS ? "When your AI voice agents are on a call, you’ll see the live transcript here. Simulate one to try it." : "When your AI voice agents are on a call, you’ll see the live transcript here."} action={DEMO_TOOLS && <Button variant="gradient" disabled={!canCall} loading={sim.isPending} onClick={startSim}><PhoneCall />Simulate call</Button>} />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {live.map((l) => (
            <LiveCallCard
              key={l.key}
              live={l}
              agentName={agents.data?.find((a) => a.id === l.call.voice_agent_id)?.name ?? 'Voice agent'}
              onDone={() => setLive((all) => all.map((x) => (x.key === l.key ? { ...x, done: true } : x)))}
              onDismiss={() => setLive((all) => all.filter((x) => x.key !== l.key))}
            />
          ))}
        </div>
      )}
      <p className="mt-6 flex items-center gap-1.5 text-xs text-muted-foreground"><Headphones className="size-3.5" aria-hidden />Listening in is silent to the caller. Whispers are heard only by the AI agent and steer its next reply.</p>
    </VoiceShell>
  )
}
