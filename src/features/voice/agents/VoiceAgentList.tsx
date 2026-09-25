import { motion } from 'framer-motion'
import { GitBranch, Pause, Play, Plus, Radio, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { Call, VoiceAgent } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { CardGridSkeleton, EmptyState, ErrorState, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/overlays'
import { Badge, Card } from '@/components/ui/primitives'
import { useList, useUpdate } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { fmt, sum } from '@/lib/utils'
import { USE_CASES, voiceById } from '../lib'
import { VoiceAvatar } from '../parts'
import { VoiceShell } from '../VoiceShell'
import { CreateVoiceAgentDialog } from './CreateVoiceAgentDialog'

export function VoiceAgentList() {
  const { can } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const agents = useList('voice_agents', { order: [{ column: 'created_at', ascending: true }] })
  const calls = useList('calls')
  const update = useUpdate('voice_agents')
  const [creating, setCreating] = useState(params.get('new') === '1')
  const canManage = can('voice.manage')
  const list = agents.data ?? []

  const open = (o: boolean) => {
    setCreating(o)
    if (!o && params.has('new')) setParams((p) => { p.delete('new'); return p }, { replace: true })
  }

  const createBtn = (
    <Tooltip content={canManage ? null : permissionHint('voice.manage')}>
      <span><Button variant="gradient" onClick={() => open(true)} disabled={!canManage}><Plus />Create voice agent</Button></span>
    </Tooltip>
  )

  return (
    <VoiceShell title="AI Voice Agents" description="Each voice agent has its own voice, personality, knowledge and call flow. Assign it to phone numbers and campaigns." actions={createBtn}>
      {agents.isLoading ? (
        <CardGridSkeleton count={3} />
      ) : agents.error ? (
        <ErrorState error={agents.error} onRetry={() => agents.refetch()} />
      ) : !list.length ? (
        <Card><EmptyState icon={Radio} title="No voice agents yet" description="Create an AI receptionist that answers calls, books appointments and sends SMS confirmations." action={createBtn} /></Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((a, i) => (
            <AgentCard
              key={a.id}
              agent={a}
              index={i}
              calls={(calls.data ?? []).filter((c) => c.voice_agent_id === a.id)}
              canManage={canManage}
              busy={update.isPending && update.variables?.id === a.id}
              onStatus={(s) => update.mutate({ id: a.id, patch: { status: s } })}
            />
          ))}
          {canManage && (
            <motion.button
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: list.length * 0.05 }}
              onClick={() => open(true)}
              className="flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-border text-muted-foreground transition hover:border-primary hover:bg-primary-soft/40 hover:text-foreground"
            >
              <span className="flex size-12 items-center justify-center rounded-2xl bg-primary-soft text-foreground"><Sparkles className="size-5" /></span>
              <span className="text-sm font-semibold">Create another voice agent</span>
              <span className="max-w-[220px] text-center text-xs">Separate lines for bookings, sales or other languages.</span>
            </motion.button>
          )}
        </div>
      )}
      <CreateVoiceAgentDialog open={creating} onOpenChange={open} />
    </VoiceShell>
  )
}

function AgentCard({ agent: a, index, calls, canManage, busy, onStatus }: { agent: VoiceAgent; index: number; calls: Call[]; canManage: boolean; busy: boolean; onStatus: (s: VoiceAgent['status']) => void }) {
  const voice = voiceById(a.voice_id)
  const answered = calls.filter((c) => c.status === 'completed')
  const stats = [
    { label: 'Calls', value: fmt.number(calls.length) },
    { label: 'Booked', value: fmt.number(calls.filter((c) => c.outcome === 'booked').length) },
    { label: 'Avg. length', value: answered.length ? fmt.duration(Math.round(sum(answered, (c) => c.duration_sec) / answered.length)) : '—' },
    { label: 'Spend', value: fmt.currency(sum(calls, (c) => c.cost)) },
  ]
  const enabled = USE_CASES.filter((u) => a.use_cases[u.key])
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }}>
      <Card className="flex h-full flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-lift">
        <div className="flex items-start gap-3">
          <VoiceAvatar active={a.status === 'active'} />
          <div className="min-w-0 flex-1">
            <Link to={a.id} className="block truncate text-[15px] font-semibold hover:underline">{a.name}</Link>
            <p className="truncate text-xs text-muted-foreground">{voice ? `${voice.name} · ${a.accent} ${a.language}` : a.language} · {a.speed.toFixed(2)}×</p>
            <div className="mt-1.5"><StatusBadge status={a.status} /></div>
          </div>
        </div>
        <p className="mt-3 line-clamp-2 text-sm italic text-muted-foreground">“{a.greeting}”</p>
        <div className="mt-3 flex min-h-6 flex-wrap gap-1.5">
          {enabled.length ? enabled.map((u) => <Badge key={u.key} variant="secondary">{u.label}</Badge>) : <span className="text-xs text-muted-foreground">No use cases switched on</span>}
        </div>
        <div className="mt-4 grid grid-cols-4 gap-1 rounded-xl bg-muted/60 p-2">
          {stats.map((s) => (
            <div key={s.label} className="min-w-0 text-center">
              <div className="truncate text-sm font-semibold tabular-nums">{s.value}</div>
              <div className="truncate text-[10px] text-muted-foreground">{s.label}</div>
            </div>
          ))}
        </div>
        <div className="mt-auto flex items-center gap-2 pt-4">
          <Button variant="outline" size="sm" className="flex-1" asChild><Link to={a.id}>Manage</Link></Button>
          <Button variant="soft" size="sm" className="flex-1" asChild><Link to={`${a.id}/flow`}><GitBranch />Call flow</Link></Button>
          <Tooltip content={canManage ? (a.status === 'active' ? 'Pause agent' : 'Activate agent') : permissionHint('voice.manage')}>
            <span>
              <Button variant="ghost" size="icon-sm" aria-label={a.status === 'active' ? 'Pause agent' : 'Activate agent'} disabled={!canManage || busy} onClick={() => onStatus(a.status === 'active' ? 'paused' : 'active')}>
                {a.status === 'active' ? <Pause /> : <Play />}
              </Button>
            </span>
          </Tooltip>
        </div>
      </Card>
    </motion.div>
  )
}
