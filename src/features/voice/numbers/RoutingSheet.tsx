import { Bot, UserRound, UsersRound } from 'lucide-react'
import { useState } from 'react'
import type { PhoneNumber } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { Button } from '@/components/ui/button'
import { RadioCards, Select, Switch } from '@/components/ui/form-controls'
import { Sheet, SheetContent } from '@/components/ui/overlays'
import { Field, Input } from '@/components/ui/primitives'
import { useList, useUpdate } from '@/data/hooks'
import { AFTER_HOURS_LABEL } from '../lib'

export function RoutingSheet({ number, onClose }: { number: PhoneNumber | null; onClose: () => void }) {
  return (
    <Sheet open={!!number} onOpenChange={(o) => !o && onClose()}>
      <SheetContent title={number ? `Routing for ${number.number}` : 'Routing'} description="Who answers inbound calls, and when." width="max-w-md">
        {number && <RoutingForm key={number.id} number={number} onDone={onClose} />}
      </SheetContent>
    </Sheet>
  )
}

function RoutingForm({ number: n, onDone }: { number: PhoneNumber; onDone: () => void }) {
  const { members, workspace } = useWorkspace()
  const agents = useList('voice_agents')
  const teams = useList('teams')
  const update = useUpdate('phone_numbers', { success: 'Routing saved' })
  const [name, setName] = useState(n.friendly_name)
  const [routing, setRouting] = useState<PhoneNumber['routing']>(n.routing)
  const [agentId, setAgentId] = useState(n.voice_agent_id ?? '')
  const [target, setTarget] = useState(n.route_target_id ?? '')
  const [bhOnly, setBhOnly] = useState(n.business_hours_only)
  const [after, setAfter] = useState<PhoneNumber['after_hours']>(n.after_hours)
  const openDays = workspace.business_hours?.days?.filter((d) => d.open) ?? []

  const valid = routing === 'ai' ? !!agentId : !!target
  const save = () =>
    update.mutate(
      { id: n.id, patch: { friendly_name: name.trim() || n.friendly_name, routing, voice_agent_id: agentId || null, route_target_id: routing === 'ai' ? null : target || null, business_hours_only: bhOnly, after_hours: after } },
      { onSuccess: onDone },
    )

  return (
    <div className="space-y-5 p-5">
      <Field label="Friendly name" htmlFor="rt-name">
        <Input id="rt-name" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>

      <Field label="Inbound calls go to">
        <RadioCards
          value={routing}
          onChange={setRouting}
          options={[
            { value: 'ai', label: 'AI voice agent', description: 'Answers instantly, 24/7.', icon: <Bot /> },
            { value: 'team', label: 'A team', description: 'Rings everyone in the team at once.', icon: <UsersRound /> },
            { value: 'user', label: 'One person', description: 'Rings a single team member’s softphone.', icon: <UserRound /> },
          ]}
        />
      </Field>

      {routing === 'ai' ? (
        <Field label="Voice agent">
          <Select value={agentId} onValueChange={setAgentId} placeholder="Choose a voice agent" options={(agents.data ?? []).map((a) => ({ value: a.id, label: a.name }))} aria-label="Voice agent" />
        </Field>
      ) : routing === 'team' ? (
        <Field label="Team">
          <Select value={target} onValueChange={setTarget} placeholder="Choose a team" options={(teams.data ?? []).map((t) => ({ value: t.id, label: t.name }))} aria-label="Team" />
        </Field>
      ) : (
        <Field label="Team member">
          <Select value={target} onValueChange={setTarget} placeholder="Choose a person" options={members.map((m) => ({ value: m.user_id, label: m.profile?.full_name ?? m.user_id }))} aria-label="Team member" />
        </Field>
      )}

      <div className="rounded-xl border border-border/70 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <label htmlFor="rt-bh" className="text-sm font-medium">Only during business hours</label>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {openDays.length ? `Open ${openDays.length} day${openDays.length === 1 ? '' : 's'} a week (${workspace.timezone}). Change hours in Settings.` : 'Uses your workspace business hours.'}
            </p>
          </div>
          <Switch id="rt-bh" checked={bhOnly} onCheckedChange={setBhOnly} />
        </div>
        {bhOnly && (
          <Field label="After hours" className="mt-4">
            <Select value={after} onValueChange={(v) => setAfter(v as PhoneNumber['after_hours'])} options={(Object.keys(AFTER_HOURS_LABEL) as PhoneNumber['after_hours'][]).map((k) => ({ value: k, label: AFTER_HOURS_LABEL[k] }))} aria-label="After hours behaviour" />
          </Field>
        )}
        {bhOnly && after === 'ai' && routing !== 'ai' && (
          <Field label="After-hours voice agent" className="mt-4">
            <Select value={agentId} onValueChange={setAgentId} placeholder="Choose a voice agent" options={(agents.data ?? []).map((a) => ({ value: a.id, label: a.name }))} aria-label="After-hours voice agent" />
          </Field>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-border/70 pt-4">
        <Button variant="ghost" onClick={onDone}>Cancel</Button>
        <Button onClick={save} loading={update.isPending} disabled={!valid}>Save routing</Button>
      </div>
    </div>
  )
}
