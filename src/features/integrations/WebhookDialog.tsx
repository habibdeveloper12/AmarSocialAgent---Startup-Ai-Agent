// Create / edit a webhook endpoint.

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { Webhook } from '@shared/types.ts'
import { Button } from '@/components/ui/button'
import { Checkbox, Switch } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Field, Input, Label } from '@/components/ui/primitives'
import { useInsert, useUpdate } from '@/data/hooks'
import { groupBy } from '@/lib/utils'
import { WEBHOOK_EVENTS } from './catalogue'
import { newWebhookSecret } from './parts'

const GROUPS = groupBy(WEBHOOK_EVENTS, (e) => e.group)

export function WebhookDialog({ open, onOpenChange, webhook }: { open: boolean; onOpenChange: (v: boolean) => void; webhook: Webhook | null }) {
  const [url, setUrl] = useState('')
  const [events, setEvents] = useState<string[]>([])
  const [enabled, setEnabled] = useState(true)
  const [touched, setTouched] = useState(false)
  const insert = useInsert('webhooks')
  const update = useUpdate('webhooks')

  useEffect(() => {
    if (!open) return
    setUrl(webhook?.url ?? '')
    setEvents(webhook?.events ?? ['message.received', 'contact.created'])
    setEnabled(webhook?.enabled ?? true)
    setTouched(false)
  }, [open, webhook])

  let urlError: string | null = null
  try {
    const u = new URL(url.trim())
    if (u.protocol !== 'https:') urlError = 'Use an https:// URL so payloads are encrypted in transit.'
  } catch {
    urlError = 'Enter a full URL, e.g. https://example.com.au/hooks/amarsocialchat'
  }
  const eventsError = events.length === 0 ? 'Choose at least one event.' : null

  const toggle = (v: string, on: boolean) => setEvents((e) => (on ? [...new Set([...e, v])] : e.filter((x) => x !== v)))

  const submit = () => {
    setTouched(true)
    if (urlError || eventsError) return
    const body = { url: url.trim(), events, enabled }
    const done = () => { toast.success(webhook ? 'Webhook updated' : 'Webhook created', { description: webhook ? undefined : 'Copy the signing secret to verify payloads.' }); onOpenChange(false) }
    if (webhook) update.mutate({ id: webhook.id, patch: body }, { onSuccess: done })
    else insert.mutate({ ...body, secret: newWebhookSecret(), deliveries: [] }, { onSuccess: done })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md" title={webhook ? 'Edit webhook' : 'Add webhook'} description="We’ll POST a signed JSON payload to this URL whenever a selected event happens.">
        <form onSubmit={(e) => { e.preventDefault(); submit() }}>
          <DialogBody>
            <Field label="Endpoint URL" htmlFor="wh-url">
              <Input id="wh-url" type="url" inputMode="url" autoFocus placeholder="https://example.com.au/hooks/amarsocialchat" value={url} onChange={(e) => setUrl(e.target.value)} aria-invalid={touched && !!urlError} className="font-mono text-[13px]" />
            </Field>
            {touched && urlError && <p role="alert" className="-mt-2 text-xs text-danger">{urlError}</p>}

            <fieldset className="space-y-3">
              <div className="flex items-center justify-between">
                <legend className="text-sm font-medium">Events</legend>
                <div className="flex gap-1">
                  <Button type="button" size="sm" variant="ghost" onClick={() => setEvents(WEBHOOK_EVENTS.map((e) => e.value))}>Select all</Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setEvents([])}>Clear</Button>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {Object.entries(GROUPS).map(([group, list]) => (
                  <div key={group} className="rounded-xl border border-border p-3">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{group}</p>
                    <div className="space-y-2">
                      {list.map((e) => (
                        <label key={e.value} className="flex cursor-pointer items-start gap-2.5 text-sm">
                          <Checkbox className="mt-0.5" checked={events.includes(e.value)} onCheckedChange={(v) => toggle(e.value, v === true)} />
                          <span className="min-w-0">
                            <span className="block">{e.label}</span>
                            <span className="block font-mono text-[11px] text-muted-foreground">{e.value}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              {touched && eventsError && <p role="alert" className="text-xs text-danger">{eventsError}</p>}
            </fieldset>

            <div className="flex items-center justify-between gap-4 rounded-xl bg-muted/60 p-3">
              <div>
                <Label htmlFor="wh-enabled">Enabled</Label>
                <p className="text-xs text-muted-foreground">Paused webhooks keep their settings but receive nothing.</p>
              </div>
              <Switch id="wh-enabled" checked={enabled} onCheckedChange={setEnabled} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={insert.isPending || update.isPending}>{webhook ? 'Save changes' : 'Add webhook'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
