// Scheduled email reports: list, create, pause and delete rows in report_schedules.
// `tab` stores a comma-separated list of analytics tab ids (e.g. "social,ads").

import { CalendarClock, Mail, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ROLE_RANK } from '@shared/rls.ts'
import type { ReportSchedule } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { EmptyState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Checkbox, Segmented, Switch } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter, Tooltip } from '@/components/ui/overlays'
import { Badge, Field, Input, Separator, Skeleton, Textarea } from '@/components/ui/primitives'
import { useInsert, useList, useRemove, useUpdate } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { fmt } from '@/lib/utils'
import { humanise } from './lib'

export const REPORT_TABS = [
  { id: 'social', label: 'Social' },
  { id: 'messaging', label: 'Messaging' },
  { id: 'ai', label: 'AI agents' },
  { id: 'voice', label: 'Voice' },
  { id: 'ads', label: 'Ads' },
  { id: 'team', label: 'Team' },
] as const

type Frequency = ReportSchedule['frequency']
const FREQ_LABEL: Record<Frequency, string> = { daily: 'Daily', weekly: 'Weekly (Mondays)', monthly: 'Monthly (1st)' }
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Next send time at 8am local: tomorrow, next Monday or the 1st of next month. */
export function nextRun(freq: Frequency, now = new Date()) {
  const d = new Date(now)
  d.setHours(8, 0, 0, 0)
  if (freq === 'daily') d.setDate(d.getDate() + 1)
  else if (freq === 'weekly') d.setDate(d.getDate() + (((8 - d.getDay()) % 7) || 7))
  else { d.setMonth(d.getMonth() + 1, 1) }
  return d.toISOString()
}

const tabLabel = (id: string) => REPORT_TABS.find((t) => t.id === id)?.label ?? humanise(id)

export function ScheduleDialog({ open, onOpenChange, defaultTab }: { open: boolean; onOpenChange: (o: boolean) => void; defaultTab: string }) {
  const { can, role, profile } = useWorkspace()
  const canManage = can('analytics.export') && !!role && ROLE_RANK[role] >= ROLE_RANK.manager
  const schedules = useList('report_schedules', { order: [{ column: 'created_at', ascending: false }] }, { enabled: open })
  const insert = useInsert('report_schedules', { success: 'Report scheduled' })
  const update = useUpdate('report_schedules')
  const remove = useRemove('report_schedules', { success: 'Scheduled report deleted' })

  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [tabs, setTabs] = useState<string[]>([defaultTab])
  const [freq, setFreq] = useState<Frequency>('weekly')
  const [recipients, setRecipients] = useState('')
  const [touched, setTouched] = useState(false)

  const emails = recipients.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean)
  const badEmails = emails.filter((e) => !EMAIL.test(e))
  const errors = {
    name: !name.trim() ? 'Give the report a name.' : null,
    tabs: !tabs.length ? 'Choose at least one section.' : null,
    recipients: !emails.length ? 'Add at least one recipient.' : badEmails.length ? `Check ${badEmails.join(', ')}` : null,
  }
  const valid = !errors.name && !errors.tabs && !errors.recipients

  function startCreate() {
    setName('')
    setTabs([defaultTab])
    setFreq('weekly')
    setRecipients(profile?.email ?? '')
    setTouched(false)
    setCreating(true)
  }

  function save() {
    setTouched(true)
    if (!valid) return
    insert.mutate(
      { name: name.trim(), tab: tabs.join(','), frequency: freq, recipients: emails, next_run_at: nextRun(freq), enabled: true },
      { onSuccess: () => setCreating(false) },
    )
  }

  const hint = permissionHint(can('analytics.export') ? 'publisher.approve' : 'analytics.export')
  const newBtn = (
    <Button size="sm" disabled={!canManage} onClick={startCreate}>
      <Plus /> New schedule
    </Button>
  )

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setCreating(false) }}>
      <DialogContent size="lg" title="Scheduled email reports" description="Send a PDF summary of selected analytics sections to your team or clients.">
        {creating ? (
          <>
            <DialogBody>
              <Field label="Report name" htmlFor="rs-name">
                <Input id="rs-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Weekly client summary" autoFocus />
                {touched && errors.name && <p className="mt-1 text-xs text-[#a3271e] dark:text-[#ff9b92]">{errors.name}</p>}
              </Field>
              <fieldset>
                <legend className="mb-2 text-sm font-medium">Sections to include</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {REPORT_TABS.map((t) => {
                    const checked = tabs.includes(t.id)
                    return (
                      <label key={t.id} className="flex cursor-pointer items-center gap-2 rounded-xl border border-border/70 px-3 py-2 text-sm hover:bg-muted/40">
                        <Checkbox checked={checked} onCheckedChange={(v) => setTabs((cur) => (v ? [...cur, t.id] : cur.filter((x) => x !== t.id)))} />
                        {t.label}
                      </label>
                    )
                  })}
                </div>
                {touched && errors.tabs && <p className="mt-1 text-xs text-[#a3271e] dark:text-[#ff9b92]">{errors.tabs}</p>}
              </fieldset>
              <div>
                <div className="mb-2 text-sm font-medium">Frequency</div>
                <Segmented<Frequency> value={freq} onChange={setFreq} options={[{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }]} />
                <p className="mt-1.5 text-xs text-muted-foreground">First send: {fmt.dateTime(nextRun(freq))}</p>
              </div>
              <Field label="Recipients" htmlFor="rs-recipients" hint="Separate email addresses with commas or new lines.">
                <Textarea id="rs-recipients" rows={3} value={recipients} onChange={(e) => setRecipients(e.target.value)} placeholder="owner@example.com, client@example.com" />
                {touched && errors.recipients && <p className="mt-1 text-xs text-[#a3271e] dark:text-[#ff9b92]">{errors.recipients}</p>}
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setCreating(false)}>Back</Button>
              <Button loading={insert.isPending} onClick={save}>Schedule report</Button>
            </DialogFooter>
          </>
        ) : (
          <DialogBody>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">{schedules.data?.length ? `${schedules.data.length} scheduled report${schedules.data.length === 1 ? '' : 's'}` : 'Nothing scheduled yet'}</p>
              {canManage ? newBtn : <Tooltip content={hint}><span tabIndex={0}>{newBtn}</span></Tooltip>}
            </div>
            <Separator />
            {schedules.isLoading ? (
              <div className="space-y-2">{Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
            ) : !schedules.data?.length ? (
              <EmptyState compact icon={CalendarClock} title="No scheduled reports" description="Email a summary to your team or clients every day, week or month." action={canManage ? newBtn : undefined} />
            ) : (
              <ul className="space-y-2">
                {schedules.data.map((s) => (
                  <li key={s.id} className="flex flex-col gap-3 rounded-xl border border-border/70 p-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{s.name}</span>
                        <Badge variant={s.enabled ? 'success' : 'muted'}>{s.enabled ? 'Active' : 'Paused'}</Badge>
                        <Badge variant="outline">{FREQ_LABEL[s.frequency]}</Badge>
                      </div>
                      <div className="flex flex-wrap gap-1">{s.tab.split(',').filter(Boolean).map((t) => <Badge key={t} variant="secondary">{tabLabel(t)}</Badge>)}</div>
                      <p className="flex items-start gap-1.5 text-xs text-muted-foreground"><Mail className="mt-0.5 size-3.5 shrink-0" /><span className="break-all">{s.recipients.join(', ')}</span></p>
                      <p className="text-xs text-muted-foreground">{s.enabled ? `Next send ${fmt.dateTime(s.next_run_at)}` : 'Paused — no emails will be sent'}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Tooltip content={canManage ? (s.enabled ? 'Pause' : 'Resume') : hint}>
                        <span tabIndex={canManage ? -1 : 0}>
                          <Switch checked={s.enabled} disabled={!canManage} aria-label={`${s.enabled ? 'Pause' : 'Resume'} ${s.name}`} onCheckedChange={(v) => update.mutate({ id: s.id, patch: { enabled: v, next_run_at: v ? nextRun(s.frequency) : s.next_run_at } })} />
                        </span>
                      </Tooltip>
                      <Tooltip content={canManage ? 'Delete' : hint}>
                        <span tabIndex={canManage ? -1 : 0}>
                          <Button variant="ghost" size="icon-sm" disabled={!canManage || remove.isPending} aria-label={`Delete ${s.name}`} onClick={() => remove.mutate(s.id)}>
                            <Trash2 />
                          </Button>
                        </span>
                      </Tooltip>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </DialogBody>
        )}
      </DialogContent>
    </Dialog>
  )
}
