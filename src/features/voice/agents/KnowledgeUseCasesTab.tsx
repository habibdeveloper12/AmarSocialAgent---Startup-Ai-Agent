import { BookOpen, ExternalLink, Phone } from 'lucide-react'
import { Link } from 'react-router-dom'
import { f } from '@shared/db.ts'
import type { PhoneNumber, VoiceAgent } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { EmptyState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Select, Switch } from '@/components/ui/form-controls'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Skeleton } from '@/components/ui/primitives'
import { useList } from '@/data/hooks'
import { SaveBar } from '@/features/ai-agents/useDraft'
import { KNOWLEDGE_TYPES } from '@/features/ai-agents/lib'
import { fmt, groupBy } from '@/lib/utils'
import { USE_CASES } from '../lib'
import { useVoiceDraft } from '../useVoiceDraft'

export function KnowledgeUseCasesTab({ agent, numbers }: { agent: VoiceAgent; numbers: PhoneNumber[] }) {
  const { can } = useWorkspace()
  const ro = !can('voice.manage')
  const { draft, set, dirty, save, discard, saving } = useVoiceDraft(agent, ['knowledge_agent_id', 'use_cases'])
  const ai = useList('ai_agents')
  const kbId = draft.knowledge_agent_id
  const items = useList('knowledge_items', { filters: [f.eq('agent_id', kbId)] }, { enabled: !!kbId })
  const kbAgent = ai.data?.find((a) => a.id === kbId)
  const byType = groupBy(items.data ?? [], (i) => i.type)

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader><div><CardTitle>Knowledge base</CardTitle><CardDescription>The voice agent answers from an AI sales agent’s knowledge, so chat and phone always give the same answers.</CardDescription></div></CardHeader>
        <CardContent className="space-y-4">
          <Field label="Use knowledge from">
            <Select
              value={kbId ?? 'none'}
              onValueChange={(v) => set('knowledge_agent_id', v === 'none' ? null : v)}
              options={[{ value: 'none', label: 'No knowledge base' }, ...(ai.data ?? []).map((a) => ({ value: a.id, label: `${a.avatar} ${a.name}` }))]}
              disabled={ro}
              aria-label="Knowledge base"
            />
          </Field>
          {!kbId ? (
            <EmptyState compact icon={BookOpen} title="No knowledge linked" description="Without knowledge the agent can only follow its call flow and instructions." action={<Button size="sm" variant="outline" asChild><Link to="/ai-agents">Open AI sales agents</Link></Button>} />
          ) : items.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <div className="rounded-xl bg-muted/60 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">{fmt.number(items.data?.length ?? 0)} knowledge items</div>
                  <div className="text-xs text-muted-foreground">{kbAgent?.last_trained_at ? `Trained ${fmt.relative(kbAgent.last_trained_at)}` : 'Not trained yet'}</div>
                </div>
                <Button variant="outline" size="sm" asChild><Link to={`/ai-agents/${kbId}?tab=knowledge`}>Manage<ExternalLink /></Link></Button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {Object.entries(byType).map(([t, list]) => (
                  <Badge key={t} variant="outline">{KNOWLEDGE_TYPES[t as keyof typeof KNOWLEDGE_TYPES]?.plural ?? t} · {list.length}</Badge>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><div><CardTitle>Use cases</CardTitle><CardDescription>Choose when this agent picks up or places calls.</CardDescription></div></CardHeader>
        <CardContent className="divide-y divide-border/70">
          {USE_CASES.map((u) => (
            <div key={u.key} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <div>
                <label htmlFor={`uc-${u.key}`} className="text-sm font-medium">{u.label}</label>
                <p className="mt-0.5 text-xs text-muted-foreground">{u.description}</p>
              </div>
              <Switch id={`uc-${u.key}`} checked={draft.use_cases[u.key]} disabled={ro} onCheckedChange={(v) => set('use_cases', { ...draft.use_cases, [u.key]: v })} />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <div><CardTitle>Phone numbers</CardTitle><CardDescription>Inbound calls to these numbers are answered by this agent.</CardDescription></div>
          <Button variant="outline" size="sm" asChild><Link to="/voice/numbers">Manage numbers</Link></Button>
        </CardHeader>
        <CardContent>
          {!numbers.length ? (
            <EmptyState compact icon={Phone} title="No numbers assigned" description="Assign a number so this agent can answer inbound calls." action={<Button size="sm" asChild><Link to="/voice/numbers">Assign a number</Link></Button>} />
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {numbers.map((n) => (
                <li key={n.id} className="flex items-center gap-3 rounded-xl border border-border/70 p-3">
                  <span className="flex size-9 items-center justify-center rounded-full bg-accent-soft"><Phone className="size-4" aria-hidden /></span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold tabular-nums">{n.number}</div>
                    <div className="truncate text-xs text-muted-foreground">{n.friendly_name}{n.business_hours_only ? ' · business hours only' : ''}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <div className="lg:col-span-2"><SaveBar dirty={dirty} saving={saving} onSave={save} onDiscard={discard} disabled={ro} /></div>
    </div>
  )
}
