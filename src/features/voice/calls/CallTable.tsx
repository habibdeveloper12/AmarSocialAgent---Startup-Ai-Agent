import { ArrowDownLeft, ArrowUpRight, Bot, UserRound } from 'lucide-react'
import { useState } from 'react'
import type { Call } from '@shared/types.ts'
import { StatusBadge } from '@/components/common'
import { Card } from '@/components/ui/primitives'
import { useList } from '@/data/hooks'
import { fmt } from '@/lib/utils'
import type { useContacts } from '../hooks'
import { USE_CASE_LABEL } from '../lib'
import { OutcomeBadge, SentimentLabel } from '../parts'
import { CallDetailSheet } from './CallDetailSheet'

type Contacts = ReturnType<typeof useContacts>

/** Horizontally scrollable call table. Uncontrolled: opens its own detail sheet. Controlled (onSelect): the parent renders the sheet. */
export function CallTable({ calls, contacts, hideAgent, onSelect }: { calls: Call[]; contacts: Contacts; hideAgent?: boolean; onSelect?: (id: string | null) => void }) {
  const [local, setLocal] = useState<string | null>(null)
  const agents = useList('voice_agents')
  const select = onSelect ?? setLocal
  const agentName = (id: string | null) => agents.data?.find((a) => a.id === id)?.name ?? '—'

  return (
    <>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] whitespace-nowrap text-sm">
            <thead>
              <tr className="border-b border-border/70 text-left text-xs font-semibold text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Contact</th>
                <th className="px-3 py-3 font-semibold">Type</th>
                {!hideAgent && <th className="px-3 py-3 font-semibold">Agent</th>}
                <th className="px-3 py-3 font-semibold">Status</th>
                <th className="px-3 py-3 font-semibold">Outcome</th>
                <th className="px-3 py-3 font-semibold">Sentiment</th>
                <th className="px-3 py-3 text-right font-semibold">Duration</th>
                <th className="px-3 py-3 text-right font-semibold">Cost</th>
                <th className="px-4 py-3 text-right font-semibold">When</th>
              </tr>
            </thead>
            <tbody>
              {calls.map((c) => {
                const Dir = c.direction === 'inbound' ? ArrowDownLeft : ArrowUpRight
                const other = c.direction === 'inbound' ? c.from_number : c.to_number
                return (
                  <tr
                    key={c.id}
                    tabIndex={0}
                    onClick={() => select(c.id)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(c.id) } }}
                    className="cursor-pointer border-b border-border/50 transition last:border-0 hover:bg-muted/50 focus-visible:bg-muted/60 focus-visible:outline-none"
                    aria-label={`Open call with ${contacts.nameOf(c.contact_id)}`}
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium">{contacts.nameOf(c.contact_id)}</div>
                      <div className="text-xs tabular-nums text-muted-foreground">{other}</div>
                    </td>
                    <td className="px-3 py-3">
                      <span className="inline-flex items-center gap-1.5 text-xs">
                        <Dir className="size-3.5 text-muted-foreground" aria-hidden />
                        <span>{c.direction === 'inbound' ? 'Inbound' : 'Outbound'}</span>
                      </span>
                      {c.use_case !== 'inbound' && <div className="text-[11px] text-muted-foreground">{USE_CASE_LABEL[c.use_case]}</div>}
                    </td>
                    {!hideAgent && (
                      <td className="px-3 py-3 text-xs">
                        <span className="inline-flex items-center gap-1.5">
                          {c.handled_by === 'ai' ? <Bot className="size-3.5 text-muted-foreground" aria-hidden /> : <UserRound className="size-3.5 text-muted-foreground" aria-hidden />}
                          {c.handled_by === 'ai' ? agentName(c.voice_agent_id) : 'Team member'}
                        </span>
                      </td>
                    )}
                    <td className="px-3 py-3"><StatusBadge status={c.status} /></td>
                    <td className="px-3 py-3"><OutcomeBadge outcome={c.outcome} /></td>
                    <td className="px-3 py-3"><SentimentLabel sentiment={c.sentiment} /></td>
                    <td className="px-3 py-3 text-right tabular-nums">{c.duration_sec ? fmt.duration(c.duration_sec) : '—'}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{fmt.currency(c.cost, 'AUD', 2)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-muted-foreground">{fmt.short(c.started_at)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>
      {!onSelect && <CallDetailSheet callId={local} onClose={() => select(null)} />}
    </>
  )
}
