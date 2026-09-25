import { AlertTriangle, Link2, Plug } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { CHANNELS } from '@shared/channels.ts'
import type { AiAgent, Channel } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { CapabilityGate, ChannelIcon } from '@/components/channel'
import { EmptyState, ListSkeleton, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/form-controls'
import { Tooltip } from '@/components/ui/overlays'
import { Badge, Card } from '@/components/ui/primitives'
import { useList, useUpdate } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { fmt } from '@/lib/utils'

/** Which channels this agent answers. A channel has at most one AI agent (channel.settings.ai_agent_id drives inbound routing). */
export function ChannelsTab({ agent }: { agent: AiAgent }) {
  const { can } = useWorkspace()
  const canAssign = can('channels.manage')
  const channels = useList('channels', { order: [{ column: 'name', ascending: true }] })
  const agents = useList('ai_agents')
  const updateChannel = useUpdate('channels')
  const updateAgent = useUpdate('ai_agents')
  const [busy, setBusy] = useState<string | null>(null)

  const all = (channels.data ?? []).filter((c) => c.status !== 'disconnected')
  const others = (agents.data ?? []).filter((a) => a.id !== agent.id)
  const ownerOf = (c: Channel) => (c.settings?.ai_agent_id ? (agents.data ?? []).find((a) => a.id === c.settings.ai_agent_id) : undefined)
  const assigned = all.filter((c) => ownerOf(c)?.id === agent.id || (!c.settings?.ai_agent_id && agent.channel_ids.includes(c.id)))

  async function toggle(c: Channel, on: boolean) {
    setBusy(c.id)
    try {
      await updateChannel.mutateAsync({ id: c.id, patch: { settings: { ...c.settings, ai_agent_id: on ? agent.id : null } } })
      // Keep ai_agents.channel_ids in step: one agent per channel.
      if (on) {
        for (const o of others.filter((a) => a.channel_ids.includes(c.id))) {
          await updateAgent.mutateAsync({ id: o.id, patch: { channel_ids: o.channel_ids.filter((x) => x !== c.id) } })
        }
      }
      const ids = on ? [...new Set([...agent.channel_ids, c.id])] : agent.channel_ids.filter((x) => x !== c.id)
      await updateAgent.mutateAsync({ id: agent.id, patch: { channel_ids: ids } })
      toast.success(on ? `${agent.name} now answers ${c.name}` : `${agent.name} removed from ${c.name}`, {
        description: on && agent.status !== 'active' ? 'The agent is not live yet — activate it to start replying.' : undefined,
      })
    } catch {
      /* hooks already toast the error */
    } finally {
      setBusy(null)
    }
  }

  if (channels.isLoading || agents.isLoading) return <Card className="p-5"><ListSkeleton rows={5} /></Card>
  if (!all.length) {
    return (
      <Card>
        <EmptyState icon={Plug} title="No channels connected" description="Connect Facebook, Instagram, WhatsApp, live chat or SMS so this agent has somewhere to answer." action={<Button variant="gradient" asChild><Link to="/channels"><Plug />Connect a channel</Link></Button>} />
      </Card>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {agent.status !== 'active' && assigned.length > 0 && (
        <p className="flex items-start gap-2 rounded-xl bg-warning-soft px-4 py-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>{agent.name} is {agent.status === 'paused' ? 'paused' : 'a draft'}, so these channels are answered by your team until you activate it.</span>
        </p>
      )}
      <Card className="divide-y divide-border/70">
        <div className="flex flex-col gap-1 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-[15px] font-semibold">Channels answered by {agent.name}</h3>
            <p className="mt-0.5 text-sm text-muted-foreground">Each channel has one AI agent. Turning a channel on here moves it from any other agent.</p>
          </div>
          <Badge variant="muted">{assigned.length} of {all.length} on</Badge>
        </div>
        {all.map((c) => {
          const owner = ownerOf(c)
          const on = assigned.includes(c)
          const takenBy = owner && owner.id !== agent.id ? owner : undefined
          const control = (
            <Switch
              checked={on}
              disabled={!canAssign || busy === c.id}
              onCheckedChange={(v) => toggle(c, v)}
              aria-label={`${agent.name} answers ${c.name}`}
            />
          )
          return (
            <div key={c.id} className="flex items-center gap-4 px-5 py-4">
              <ChannelIcon type={c.type} size={36} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-semibold">{c.name}</span>
                  <StatusBadge status={c.status} />
                </div>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {CHANNELS[c.type].shortLabel} · {c.handle}
                  {c.last_synced_at && <> · synced {fmt.relative(c.last_synced_at)}</>}
                </p>
                {takenBy && <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Link2 className="size-3" />Currently answered by {takenBy.name}</p>}
              </div>
              <CapabilityGate channel={c.type} capability="can_read_dms">
                {canAssign ? control : <Tooltip content={permissionHint('channels.manage')}><span>{control}</span></Tooltip>}
              </CapabilityGate>
            </div>
          )
        })}
      </Card>
      <p className="text-center text-xs text-muted-foreground">
        Signatures, working hours and auto-assignment live in <Link to="/channels" className="text-[#2b6cb0] hover:underline dark:text-accent">channel settings</Link>.
      </p>
    </div>
  )
}
