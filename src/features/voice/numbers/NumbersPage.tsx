import { Bot, Clock, Phone, Plus, Settings2, UserRound, UsersRound } from 'lucide-react'
import { useState } from 'react'
import type { PhoneNumber } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { EmptyState, ErrorState, ListSkeleton, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/overlays'
import { Badge, Card } from '@/components/ui/primitives'
import { useList } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { fmt, sum } from '@/lib/utils'
import { AFTER_HOURS_LABEL, TYPE_LABEL } from '../lib'
import { VoiceShell } from '../VoiceShell'
import { BuyNumberDialog } from './BuyNumberDialog'
import { RoutingSheet } from './RoutingSheet'

export function NumbersPage() {
  const { can, members } = useWorkspace()
  const numbers = useList('phone_numbers', { order: [{ column: 'created_at', ascending: true }] })
  const agents = useList('voice_agents')
  const teams = useList('teams')
  const [buying, setBuying] = useState(false)
  const [editing, setEditing] = useState<PhoneNumber | null>(null)
  const canBuy = can('voice.numbers')
  const list = numbers.data ?? []

  const routeLabel = (n: PhoneNumber) => {
    if (n.routing === 'ai') return { icon: Bot, text: agents.data?.find((a) => a.id === n.voice_agent_id)?.name ?? 'No agent assigned' }
    if (n.routing === 'team') return { icon: UsersRound, text: teams.data?.find((t) => t.id === n.route_target_id)?.name ?? 'Team' }
    return { icon: UserRound, text: members.find((m) => m.user_id === n.route_target_id)?.profile?.full_name ?? 'Team member' }
  }

  const buyBtn = (
    <Tooltip content={canBuy ? null : permissionHint('voice.numbers')}>
      <span><Button variant="gradient" disabled={!canBuy} onClick={() => setBuying(true)}><Plus />Buy a number</Button></span>
    </Tooltip>
  )

  return (
    <VoiceShell title="Phone numbers" description="Australian local, mobile and toll-free numbers. Choose who answers, when, and what happens after hours." actions={buyBtn}>
      {!!list.length && (
        <div className="mb-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
          <span><span className="font-semibold text-foreground">{list.length}</span> number{list.length === 1 ? '' : 's'}</span>
          <span><span className="font-semibold text-foreground">{list.filter((n) => n.routing === 'ai').length}</span> answered by AI</span>
          <span><span className="font-semibold text-foreground">{fmt.currency(sum(list, (n) => n.monthly_cost))}</span> per month</span>
        </div>
      )}
      {numbers.isLoading ? (
        <Card className="p-5"><ListSkeleton rows={4} /></Card>
      ) : numbers.error ? (
        <ErrorState error={numbers.error} onRetry={() => numbers.refetch()} />
      ) : !list.length ? (
        <Card><EmptyState icon={Phone} title="No phone numbers yet" description="Buy a number in seconds and let your AI voice agent answer it." action={buyBtn} /></Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] whitespace-nowrap text-sm">
              <thead>
                <tr className="border-b border-border/70 text-left text-xs font-semibold text-muted-foreground">
                  <th className="px-4 py-3 font-semibold">Number</th>
                  <th className="px-3 py-3 font-semibold">Type</th>
                  <th className="px-3 py-3 font-semibold">Inbound routing</th>
                  <th className="px-3 py-3 font-semibold">Hours</th>
                  <th className="px-3 py-3 font-semibold">After hours</th>
                  <th className="px-3 py-3 text-right font-semibold">Monthly</th>
                  <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {list.map((n) => {
                  const r = routeLabel(n)
                  const Icon = r.icon
                  return (
                    <tr key={n.id} className="border-b border-border/50 last:border-0">
                      <td className="px-4 py-3">
                        <div className="font-semibold tabular-nums">{n.number}</div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">{n.friendly_name}{n.status !== 'active' && <StatusBadge status={n.status} />}</div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="text-xs">{TYPE_LABEL[n.type]}</div>
                        <div className="mt-1 flex gap-1">
                          {n.capabilities.voice && <Badge variant="outline">Voice</Badge>}
                          {n.capabilities.sms && <Badge variant="outline">SMS</Badge>}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span className="inline-flex items-center gap-1.5 text-sm"><Icon className="size-4 text-muted-foreground" aria-hidden />{r.text}</span>
                        <div className="text-[11px] text-muted-foreground">{n.routing === 'ai' ? 'AI voice agent' : n.routing === 'team' ? 'Rings the team' : 'Rings one person'}</div>
                      </td>
                      <td className="px-3 py-3 text-xs">
                        <span className="inline-flex items-center gap-1.5"><Clock className="size-3.5 text-muted-foreground" aria-hidden />{n.business_hours_only ? 'Business hours only' : 'Always on'}</span>
                      </td>
                      <td className="px-3 py-3 text-xs">{n.business_hours_only ? AFTER_HOURS_LABEL[n.after_hours] : <span className="text-muted-foreground">Not needed</span>}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{fmt.currency(n.monthly_cost)}</td>
                      <td className="px-4 py-3 text-right">
                        <Tooltip content={canBuy ? 'Edit routing' : permissionHint('voice.numbers')}>
                          <span><Button variant="outline" size="sm" disabled={!canBuy} onClick={() => setEditing(n)}><Settings2 />Routing</Button></span>
                        </Tooltip>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <BuyNumberDialog open={buying} onOpenChange={setBuying} onBought={(n) => setEditing(n)} />
      <RoutingSheet number={editing} onClose={() => setEditing(null)} />
    </VoiceShell>
  )
}
