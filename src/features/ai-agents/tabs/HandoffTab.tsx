import { Clock, Gauge, KeyRound, MessageCircleQuestion, Route, Target, UserRound } from 'lucide-react'
import type { ReactNode } from 'react'
import type { AiAgent, HandoffRules } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { RadioCards, Segmented, Select, Slider, Switch } from '@/components/ui/form-controls'
import { Card, Textarea } from '@/components/ui/primitives'
import { useList } from '@/data/hooks'
import { ChipsInput } from '../parts'
import { SaveBar, useAgentDraft } from '../useDraft'

function Rule({ icon: Icon, title, description, children, aside }: { icon: typeof Clock; title: string; description: string; children?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 p-5 sm:flex-row">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft"><Icon className="size-4" /></span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold">{title}</h4>
            <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
          </div>
          {aside}
        </div>
        {children && <div className="mt-3">{children}</div>}
      </div>
    </div>
  )
}

export function HandoffTab({ agent }: { agent: AiAgent }) {
  const { can, members } = useWorkspace()
  const ro = !can('ai.manage')
  const teams = useList('teams')
  const { draft, set, dirty, save, discard, saving } = useAgentDraft(agent, ['handoff'])
  const h = draft.handoff
  const patch = (p: Partial<HandoffRules>) => set('handoff', { ...h, ...p })
  const threshold = Math.round(h.confidence_threshold * 100)

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card className="divide-y divide-border/70">
        <div className="p-5">
          <h3 className="text-[15px] font-semibold">When should the AI hand over?</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">Rules are checked on every message, in this order. The first rule that matches hands the conversation to a human and pauses the AI.</p>
        </div>
        <Rule icon={MessageCircleQuestion} title="Contact asks for a human" description="“Can I talk to a real person?”, “speak to someone”, “agent”…" aside={<Switch checked={h.on_request} onCheckedChange={(v) => patch({ on_request: v })} disabled={ro} aria-label="Hand off when the contact asks for a human" />} />
        <Rule icon={KeyRound} title="Keywords" description="Hand off immediately when a message contains any of these words.">
          <ChipsInput value={h.keywords} onChange={(v) => patch({ keywords: v })} placeholder="Type a keyword and press Enter" disabled={ro} ariaLabel="Handoff keywords" />
        </Rule>
        <Rule icon={Gauge} title="Low AI confidence" description="If the AI isn’t sure of an answer, hand off instead of guessing." aside={<span className="rounded-lg bg-muted px-2 py-1 text-sm font-semibold tabular-nums">{threshold}%</span>}>
          <Slider value={[threshold]} min={0} max={95} step={5} onValueChange={([v]) => patch({ confidence_threshold: v / 100 })} disabled={ro} aria-label="Confidence threshold" />
          <div className="mt-1 flex justify-between text-[11px] text-muted-foreground"><span>Rarely hand off</span><span>Hand off when below {threshold}% confident</span><span>Hand off often</span></div>
        </Rule>
        <Rule icon={Target} title="Hot lead" description="Bring in a salesperson once the lead score reaches a threshold." aside={<Switch checked={h.lead_score_threshold != null} onCheckedChange={(v) => patch({ lead_score_threshold: v ? 70 : null })} disabled={ro} aria-label="Hand off hot leads" />}>
          {h.lead_score_threshold != null && (
            <div className="flex items-center gap-3">
              <Slider value={[h.lead_score_threshold]} min={10} max={100} step={5} onValueChange={([v]) => patch({ lead_score_threshold: v })} disabled={ro} aria-label="Lead score threshold" className="flex-1" />
              <span className="w-16 rounded-lg bg-muted px-2 py-1 text-center text-sm font-semibold tabular-nums">≥ {h.lead_score_threshold}</span>
            </div>
          )}
        </Rule>
        <Rule icon={Clock} title="Business hours" description="Use your workspace business hours to decide who answers.">
          <RadioCards
            className="sm:grid-cols-3"
            value={h.business_hours}
            onChange={(v) => patch({ business_hours: v })}
            options={[
              { value: 'never', label: 'Ignore hours', description: 'AI answers around the clock', disabled: ro },
              { value: 'inside', label: 'During hours', description: 'Team takes over while open', disabled: ro },
              { value: 'outside', label: 'After hours', description: 'Hand off when closed', disabled: ro },
            ]}
          />
        </Rule>
      </Card>

      <Card className="divide-y divide-border/70">
        <Rule icon={Route} title="Route handoffs to" description="Who receives the conversation and a notification.">
          <fieldset disabled={ro} className="space-y-3">
            <Segmented
              value={h.route_to.type}
              onChange={(v) => patch({ route_to: { type: v, id: v === 'round_robin' ? null : v === 'team' ? teams.data?.[0]?.id ?? null : members[0]?.user_id ?? null } })}
              options={[{ value: 'team', label: 'A team' }, { value: 'user', label: 'A person' }, { value: 'round_robin', label: 'Round robin' }]}
            />
            {h.route_to.type === 'team' && (
              <Select value={h.route_to.id ?? undefined} onValueChange={(v) => patch({ route_to: { type: 'team', id: v } })} disabled={ro} placeholder="Choose a team" options={(teams.data ?? []).map((t) => ({ value: t.id, label: `${t.name} · ${t.member_ids.length} members` }))} />
            )}
            {h.route_to.type === 'user' && (
              <Select value={h.route_to.id ?? undefined} onValueChange={(v) => patch({ route_to: { type: 'user', id: v } })} disabled={ro} placeholder="Choose a person" options={members.filter((m) => m.status === 'active' && m.role !== 'viewer').map((m) => ({ value: m.user_id, label: `${m.profile?.full_name ?? 'Member'} · ${m.role}` }))} />
            )}
            {h.route_to.type === 'round_robin' && <p className="flex items-center gap-2 rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground"><UserRound className="size-4" />Shared evenly between available agents, skipping anyone offline.</p>}
          </fieldset>
        </Rule>
        <Rule icon={MessageCircleQuestion} title="Holding message" description="Sent to the contact while they wait for a person.">
          <Textarea rows={2} value={h.holding_message} onChange={(e) => patch({ holding_message: e.target.value })} disabled={ro} aria-label="Holding message" />
        </Rule>
      </Card>
      <SaveBar dirty={dirty} saving={saving} onSave={save} onDiscard={discard} disabled={ro} />
    </div>
  )
}
