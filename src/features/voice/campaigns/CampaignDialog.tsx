import { Rocket, ShieldCheck } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import type { CallCampaign } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { Button } from '@/components/ui/button'
import { Checkbox, Select } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter, Tooltip } from '@/components/ui/overlays'
import { Field, Input, Separator, Textarea } from '@/components/ui/primitives'
import { useInsert, useList, useUpdate } from '@/data/hooks'
import { cn } from '@/lib/utils'
import { useContacts } from '../hooks'
import { DAYS, ineligibleReason, RETRY_INTERVALS } from '../lib'
import { ContactPicker } from './ContactPicker'

const toLocalInput = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}


function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  )
}

export function CampaignDialog({ open, onOpenChange, campaign }: { open: boolean; onOpenChange: (o: boolean) => void; campaign: CallCampaign | null }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={campaign ? `Edit ${campaign.name}` : 'New outbound campaign'} description="Choose who to call, when, and how often to retry. Launching requires a consent confirmation." size="xl">
        {open && <CampaignForm key={campaign?.id ?? 'new'} campaign={campaign} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function CampaignForm({ campaign, onDone }: { campaign: CallCampaign | null; onDone: () => void }) {
  const { workspace } = useWorkspace()
  const agents = useList('voice_agents')
  const contacts = useContacts()
  const insert = useInsert('call_campaigns')
  const update = useUpdate('call_campaigns')
  const [name, setName] = useState(campaign?.name ?? '')
  const [agentId, setAgentId] = useState(campaign?.voice_agent_id ?? '')
  const [ids, setIds] = useState<string[]>(campaign?.contact_ids ?? [])
  const [start, setStart] = useState(toLocalInput(campaign?.schedule_start ?? null))
  const [win, setWin] = useState(campaign?.call_window ?? { start: '10:00', end: '17:00', days: [1, 2, 3, 4, 5], timezone: workspace.timezone })
  const [retry, setRetry] = useState(campaign?.retry ?? { max_attempts: 2, interval_minutes: 240 })
  const [dncText, setDncText] = useState((campaign?.dnc_list ?? []).join('\n'))
  const [consent, setConsent] = useState(campaign?.consent_confirmed ?? false)
  const dnc = dncText.split(/[\n,]/).map((s) => s.trim()).filter(Boolean)
  const agentList = agents.data ?? []
  const effectiveAgent = agentId || agentList[0]?.id || ''

  // Contacts that became ineligible (e.g. added to the DNC list) are dropped on save.
  const clean = ids.filter((id) => { const c = contacts.get(id); return c && !ineligibleReason(c, dnc) })
  const windowOk = win.start < win.end && win.days.length > 0
  const canSave = !!name.trim() && !!effectiveAgent && windowOk
  const canLaunch = canSave && consent && clean.length > 0
  const busy = insert.isPending || update.isPending

  const persist = async (launch: boolean) => {
    const scheduleIso = start ? new Date(start).toISOString() : null
    const future = scheduleIso && new Date(scheduleIso).getTime() > Date.now()
    const status: CallCampaign['status'] = launch ? (future ? 'scheduled' : 'running') : (campaign?.status === 'paused' ? 'paused' : campaign?.status ?? 'draft')
    const patch: Partial<CallCampaign> = {
      name: name.trim(), voice_agent_id: effectiveAgent, contact_ids: clean, schedule_start: scheduleIso, call_window: win, retry,
      consent_confirmed: consent, dnc_list: dnc, status,
      stats: { ...(campaign?.stats ?? { called: 0, connected: 0, booked: 0 }), total: clean.length },
    }
    if (campaign) await update.mutateAsync({ id: campaign.id, patch })
    else await insert.mutateAsync(patch)
    toast.success(launch ? (status === 'scheduled' ? `Campaign scheduled for ${new Date(scheduleIso!).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' })}` : 'Campaign launched — calls start in the next call window') : 'Campaign saved')
    onDone()
  }

  const launchHint = !consent ? 'Confirm consent to launch' : !clean.length ? 'Add at least one contact' : !windowOk ? 'Fix the call window' : null

  return (
    <>
      <DialogBody className="space-y-6">
        <Section title="Details">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Campaign name" htmlFor="cm-name">
              <Input id="cm-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Overdue check-up reminders" />
            </Field>
            <Field label="Voice agent">
              <Select value={effectiveAgent} onValueChange={setAgentId} placeholder="Choose a voice agent" options={agentList.map((a) => ({ value: a.id, label: a.name }))} aria-label="Voice agent" />
            </Field>
          </div>
        </Section>
        <Separator />
        <Section title="Contact list" description="Filter your contacts and pick who to call. Contacts marked do-not-call or without a number are excluded automatically.">
          <ContactPicker contacts={contacts.data ?? []} loading={contacts.isLoading} value={ids} onChange={setIds} dnc={dnc} />
        </Section>
        <Separator />
        <Section title="Schedule & call window" description={`Calls are only placed inside this window (${win.timezone}). Leave the start empty to begin as soon as you launch.`}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Start" htmlFor="cm-start">
              <Input id="cm-start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label="Window opens" htmlFor="cm-ws">
              <Input id="cm-ws" type="time" value={win.start} onChange={(e) => setWin({ ...win, start: e.target.value })} />
            </Field>
            <Field label="Window closes" htmlFor="cm-we">
              <Input id="cm-we" type="time" value={win.end} onChange={(e) => setWin({ ...win, end: e.target.value })} />
            </Field>
          </div>
          <div role="group" aria-label="Calling days" className="flex flex-wrap gap-1.5">
            {DAYS.map((d) => {
              const on = win.days.includes(d.value)
              return (
                <button
                  key={d.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setWin({ ...win, days: on ? win.days.filter((x) => x !== d.value) : [...win.days, d.value] })}
                  className={cn('rounded-lg border px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-ring', on ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:text-foreground')}
                >
                  {d.short}
                </button>
              )
            })}
          </div>
          {!windowOk && <p className="text-xs font-medium text-danger">Choose at least one day, and make sure the window closes after it opens.</p>}
          <p className="text-xs text-muted-foreground">Australian telemarketing rules generally allow calls 9 am–8 pm weekdays and 9 am–5 pm Saturdays, never Sundays or national public holidays.</p>
        </Section>
        <Separator />
        <Section title="Retries" description="Unanswered calls are retried inside the call window.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Maximum attempts per contact">
              <Select value={String(retry.max_attempts)} onValueChange={(v) => setRetry({ ...retry, max_attempts: Number(v) })} options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: n === 1 ? '1 (no retries)' : `${n} attempts` }))} aria-label="Maximum attempts" />
            </Field>
            <Field label="Wait between attempts">
              <Select value={String(retry.interval_minutes)} onValueChange={(v) => setRetry({ ...retry, interval_minutes: Number(v) })} options={RETRY_INTERVALS} disabled={retry.max_attempts === 1} aria-label="Retry interval" />
            </Field>
          </div>
        </Section>
        <Separator />
        <Section title="Do-not-call list" description="Numbers here are never called by this campaign, even if they’re in the contact list.">
          <Textarea rows={3} value={dncText} onChange={(e) => setDncText(e.target.value)} placeholder={'+61 400 111 222\n+61 2 9000 0000'} aria-label="Do-not-call numbers" />
        </Section>
        <div className={cn('flex items-start gap-3 rounded-xl border p-4 transition', consent ? 'border-success bg-success-soft' : 'border-border bg-muted/40')}>
          <Checkbox id="cm-consent" checked={consent} onCheckedChange={(v) => setConsent(!!v)} className="mt-0.5" />
          <label htmlFor="cm-consent" className="cursor-pointer text-sm">
            <span className="flex items-center gap-1.5 font-semibold"><ShieldCheck className="size-4" aria-hidden />I confirm we have consent to call these contacts</span>
            <span className="mt-1 block text-xs text-muted-foreground">Contacts have an existing relationship with us or have agreed to be called, numbers are checked against the Do Not Call Register, and calls follow the ACMA telemarketing standard. The AI will identify itself and the business at the start of every call.</span>
          </label>
        </div>
      </DialogBody>
      <DialogFooter>
        <span className="mr-auto text-xs text-muted-foreground">{clean.length} contact{clean.length === 1 ? '' : 's'} will be called</span>
        <Button variant="ghost" onClick={onDone} disabled={busy}>Cancel</Button>
        <Button variant="outline" onClick={() => persist(false)} disabled={!canSave} loading={busy}>{campaign && campaign.status !== 'draft' ? 'Save changes' : 'Save draft'}</Button>
        {campaign?.status !== 'running' && (
          <Tooltip content={launchHint}>
            <span><Button variant="gradient" onClick={() => persist(true)} disabled={!canLaunch || busy}><Rocket />Launch campaign</Button></span>
          </Tooltip>
        )}
      </DialogFooter>
    </>
  )
}
