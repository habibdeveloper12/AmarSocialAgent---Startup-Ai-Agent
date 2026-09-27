import { motion } from 'framer-motion'
import { AlertTriangle, Bot, Clock, Download, MoreHorizontal, Plus, RefreshCw, Settings2, Unplug, Users } from 'lucide-react'
import { CHANNELS, type ChannelType } from '@shared/channels.ts'
import type { AiAgent, Channel } from '@shared/types.ts'
import { ChannelIcon } from '@/components/channel'
import { StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/overlays'
import { Card } from '@/components/ui/primitives'
import { cn, fmt } from '@/lib/utils'
import { CapabilityMap, assignedAgent, effectiveHealth, healthExplanation, requestedPermissions } from './channelUtils'
import { Guarded } from './Guarded'

export interface ChannelActions {
  connect: (type: ChannelType) => void
  reconnect: (ch: Channel) => void
  disconnect: (ch: Channel) => void
  settings: (ch: Channel) => void
  /** Imports recent conversations, posts and comments (real Meta channels only). */
  sync?: (ch: Channel) => void
}

const MESSAGING_ONLY: ChannelType[] = ['whatsapp', 'live_chat', 'sms', 'email']

function AccountRow({ ch, agents, actions }: { ch: Channel; agents: AiAgent[] | undefined; actions: ChannelActions }) {
  const health = effectiveHealth(ch)
  const agent = assignedAgent(ch, agents)
  const needsFix = health === 'expiring' || health === 'error'
  return (
    <div className={cn('rounded-xl border p-3', health === 'error' ? 'border-danger/40 bg-danger-soft/40' : health === 'expiring' ? 'border-warning/50 bg-warning-soft/40' : 'border-border/70 bg-muted/30')}>
      <div className="flex items-start gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{ch.name}</div>
          <div className="truncate text-xs text-muted-foreground">{ch.handle}</div>
        </div>
        <StatusBadge status={health} />
      </div>

      <p className={cn('mt-2 flex items-start gap-1.5 text-xs', needsFix ? 'text-foreground' : 'text-muted-foreground')}>
        {needsFix && <AlertTriangle className={cn('mt-px size-3.5 shrink-0', health === 'error' ? 'text-danger' : 'text-warning')} />}
        {healthExplanation(ch)}
      </p>

      <dl className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
        {!MESSAGING_ONLY.includes(ch.type) && (
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Users className="size-3.5" /><dt className="sr-only">Followers</dt>
            <dd><span className="font-semibold tabular-nums text-foreground">{fmt.compact(ch.followers)}</span> followers</dd>
          </div>
        )}
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <Clock className="size-3.5" /><dt className="sr-only">Last synced</dt>
          <dd title={fmt.dateTime(ch.last_synced_at)}>{ch.last_synced_at ? `Synced ${fmt.relative(ch.last_synced_at)}` : 'Never synced'}</dd>
        </div>
        <div className="flex w-full min-w-0 items-center gap-1.5 text-muted-foreground">
          <Bot className="size-3.5 shrink-0" /><dt className="sr-only">AI agent</dt>
          <dd className="truncate">{agent ? <><span className="mr-0.5">{agent.avatar}</span><span className="font-medium text-foreground">{agent.name}</span></> : 'No AI agent assigned'}</dd>
        </div>
      </dl>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {(health === 'disconnected' || needsFix) && (
          <Guarded permission="channels.manage">
            {(d) => <Button size="sm" onClick={() => actions.reconnect(ch)} disabled={d}><RefreshCw /> Reconnect</Button>}
          </Guarded>
        )}
        <Button size="sm" variant="outline" onClick={() => actions.settings(ch)}>
          <Settings2 /> Settings
        </Button>
        {health !== 'disconnected' && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon-sm" variant="ghost" className="ml-auto" aria-label={`More actions for ${ch.name}`}><MoreHorizontal /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <Guarded permission="channels.manage" className="block">
                {(d) => <DropdownMenuItem disabled={d} onSelect={() => actions.reconnect(ch)}><RefreshCw /> Refresh connection</DropdownMenuItem>}
              </Guarded>
              {actions.sync && (ch.type === 'facebook' || ch.type === 'instagram') && (
                <Guarded permission="channels.manage" className="block">
                  {(d) => <DropdownMenuItem disabled={d} onSelect={() => actions.sync!(ch)}><Download /> Import recent messages &amp; posts</DropdownMenuItem>}
                </Guarded>
              )}
              <DropdownMenuSeparator />
              <Guarded permission="channels.manage" className="block">
                {(d) => <DropdownMenuItem destructive disabled={d} onSelect={() => actions.disconnect(ch)}><Unplug /> Disconnect</DropdownMenuItem>}
              </Guarded>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  )
}

export function ChannelTypeCard({ type, accounts, agents, actions, index }: { type: ChannelType; accounts: Channel[]; agents: AiAgent[] | undefined; actions: ChannelActions; index: number }) {
  const def = CHANNELS[type]
  const active = accounts.filter((c) => c.status !== 'disconnected')
  return (
    <motion.div layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.25, delay: Math.min(index, 12) * 0.02 }}>
      <Card className="flex h-full flex-col p-4">
        <div className="flex items-start gap-3">
          <ChannelIcon type={type} size={40} />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[15px] font-semibold leading-tight">{def.label}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {active.length ? `${active.length} ${active.length === 1 ? def.accountNoun.toLowerCase() : 'accounts'} connected` : 'Not connected'}
            </p>
          </div>
        </div>

        <CapabilityMap type={type} className="mt-3" />

        <div className="mt-3 flex flex-1 flex-col gap-2.5">
          {accounts.length === 0 ? (
            <div className="flex flex-1 flex-col">
              <ul className="mb-4 space-y-1 text-xs text-muted-foreground">
                {requestedPermissions(type).slice(1, 4).map((p) => <li key={p} className="flex gap-1.5"><span className="mt-1.5 size-1 shrink-0 rounded-full bg-muted-foreground/60" />{p}</li>)}
              </ul>
              <div className="mt-auto">
                <Guarded permission="channels.manage">
                  {(d) => <Button className="w-full" variant="soft" onClick={() => actions.connect(type)} disabled={d}><Plus /> Connect {def.shortLabel}</Button>}
                </Guarded>
              </div>
            </div>
          ) : (
            <>
              {accounts.map((ch) => <AccountRow key={ch.id} ch={ch} agents={agents} actions={actions} />)}
              <Guarded permission="channels.manage">
                {(d) => (
                  <Button size="sm" variant="ghost" className="mt-auto self-start text-muted-foreground" onClick={() => actions.connect(type)} disabled={d}>
                    <Plus /> Add another {def.accountNoun.toLowerCase()}
                  </Button>
                )}
              </Guarded>
            </>
          )}
        </div>
      </Card>
    </motion.div>
  )
}
