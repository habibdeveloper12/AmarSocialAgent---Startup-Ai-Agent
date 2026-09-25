// Configure an integration: provider-specific fields, CRM field mapping and a mocked "Sync now".

import { AlertTriangle, ArrowLeftRight, CalendarCheck, Clock, Hash, RefreshCw, Send, Unplug } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import type { Contact, Integration } from '@shared/types.ts'
import { StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Select, Switch } from '@/components/ui/form-controls'
import { Sheet, SheetContent } from '@/components/ui/overlays'
import { Badge, Field, Input, Label, Progress, Separator, Skeleton } from '@/components/ui/primitives'
import { useList, useUpdate } from '@/data/hooks'
import { fmt, sleep } from '@/lib/utils'
import { CRM_LOCAL_FIELDS, CRM_REMOTE_FIELDS, defaultConfig, type IntegrationDef } from './catalogue'
import { AppTile, Guarded, nowIso } from './parts'

type Mapping = { local: string; remote: string; enabled: boolean }[]
type Config = Record<string, any>

const defaultMapping = (provider: string): Mapping =>
  CRM_LOCAL_FIELDS.map((f, i) => ({ local: f.value, remote: CRM_REMOTE_FIELDS[provider]?.[i] ?? f.value, enabled: i < 7 }))

const matchesProvider = (c: Contact, def: IntegrationDef) => {
  const p = (c.crm_sync?.provider ?? '').toLowerCase()
  return p === def.provider || p === def.name.toLowerCase()
}

export function ConfigureSheet({ def, row, open, onOpenChange, onDisconnect, onReconnect }: {
  def: IntegrationDef | null
  row: Integration | null
  open: boolean
  onOpenChange: (v: boolean) => void
  onDisconnect: () => void
  onReconnect: () => void
}) {
  const [form, setForm] = useState<Config>({})
  const [syncing, setSyncing] = useState(0)
  const update = useUpdate('integrations')
  const updateContact = useUpdate('contacts')
  const isCrm = def?.category === 'CRM'
  const contactsQ = useList('contacts', undefined, { enabled: open && isCrm, key: ['integration-crm-stats'] })

  useEffect(() => {
    if (!open || !def) return
    setForm({ ...defaultConfig(def), ...(def.category === 'CRM' ? { field_map: defaultMapping(def.provider) } : {}), ...(row?.config ?? {}) })
    // Reset only when opening or switching integrations.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, def?.provider, row?.id])

  const crm = useMemo(() => {
    if (!def || !isCrm) return null
    const list = (contactsQ.data ?? []).filter((c) => matchesProvider(c, def))
    const count = (s: Contact['crm_sync']['status']) => list.filter((c) => c.crm_sync.status === s).length
    return { list, synced: count('synced'), pending: count('pending'), error: count('error') }
  }, [contactsQ.data, def, isCrm])

  if (!def || !row) return null
  const connected = row.status === 'connected'
  const set = (k: string, v: unknown) => setForm((f) => ({ ...f, [k]: v }))
  const mapping: Mapping = form.field_map ?? []
  const setMap = (i: number, patch: Partial<Mapping[number]>) => set('field_map', mapping.map((m, j) => (j === i ? { ...m, ...patch } : m)))

  const save = () =>
    update.mutate({ id: row.id, patch: { config: form } }, { onSuccess: () => { toast.success(`${def.name} settings saved`); onOpenChange(false) } })

  const syncNow = async () => {
    setSyncing(5)
    try {
      for (const p of [30, 60, 85]) { await sleep(350); setSyncing(p) }
      let updated = 0
      if (crm) {
        // Push waiting contacts (capped so the demo stays quick).
        const waiting = crm.list.filter((c) => c.crm_sync.status === 'pending' || c.crm_sync.status === 'error').slice(0, 40)
        await Promise.all(waiting.map((c) => updateContact.mutateAsync({
          id: c.id,
          patch: { crm_sync: { ...c.crm_sync, status: 'synced', synced_at: nowIso(), external_id: c.crm_sync.external_id ?? `${def.provider.slice(0, 2)}_${Math.floor(Math.random() * 9e5 + 1e5)}` } },
        })))
        updated = waiting.length
      }
      await update.mutateAsync({ id: row.id, patch: { last_sync_at: nowIso(), status: 'connected' } })
      setSyncing(100)
      toast.success(`${def.name} synced`, { description: crm ? `${updated} contact${updated === 1 ? '' : 's'} pushed, everything else was already up to date.` : 'Everything is up to date.' })
    } catch {
      /* hooks toast the error */
    } finally {
      setTimeout(() => setSyncing(0), 400)
    }
  }

  const direction = String(form.sync_direction ?? 'two-way')

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        width="max-w-lg"
        title={<span className="flex items-center gap-2.5"><AppTile def={def} size={26} /> {def.name}</span>}
        description={`${def.category} · ${row.connected_at ? `connected ${fmt.date(row.connected_at)}` : 'not connected'}`}
      >
        <div className="space-y-6 p-5">
          {row.status === 'error' && (
            <div className="flex items-start gap-3 rounded-xl border border-danger/40 bg-danger-soft p-3.5 text-sm">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Connection error</p>
                <p className="mt-0.5 text-muted-foreground">{row.config?.error ?? `${def.name} rejected our last request — the credentials were revoked or expired. Reconnect to resume syncing.`}</p>
                <Guarded>{(d) => <Button size="sm" className="mt-2.5" disabled={d} onClick={onReconnect}><RefreshCw /> Reconnect</Button>}</Guarded>
              </div>
            </div>
          )}

          {/* Sync status */}
          <section className="rounded-xl border border-border bg-muted/30 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status={row.status} />
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground" title={fmt.dateTime(row.last_sync_at)}>
                <Clock className="size-3.5" /> {row.last_sync_at ? `Last synced ${fmt.relative(row.last_sync_at)}` : 'Never synced'}
              </span>
              <Guarded className="ml-auto inline-flex">
                {(d) => (
                  <Button size="sm" variant="outline" className="ml-auto" disabled={d || !connected || syncing > 0} loading={syncing > 0} onClick={syncNow}>
                    {!syncing && <RefreshCw />} Sync now
                  </Button>
                )}
              </Guarded>
            </div>
            {syncing > 0 && <Progress value={syncing} className="mt-3" />}
            {(row.config?.key_hint || row.config?.account) && (
              <p className="mt-2 text-xs text-muted-foreground">
                {row.config.key_hint ? <>Key <span className="font-mono">{row.config.key_hint}</span></> : <>Account: {row.config.account}</>}
                {row.config.portal_id && <> · Portal {row.config.portal_id}</>}
              </p>
            )}
            {crm && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {contactsQ.isLoading ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />) : (
                  <>
                    <Stat label="Synced" value={crm.synced} tone="success" />
                    <Stat label="Waiting" value={crm.pending} tone="warning" />
                    <Stat label="Failed" value={crm.error} tone="danger" />
                  </>
                )}
              </div>
            )}
          </section>

          {/* Provider fields */}
          <section className="space-y-4">
            <h3 className="text-sm font-semibold">Settings</h3>
            {def.fields.map((f) => {
              const id = `cfg-${def.provider}-${f.key}`
              if (f.type === 'switch') {
                return (
                  <div key={f.key} className="flex items-center justify-between gap-4">
                    <Label htmlFor={id} className="text-sm font-normal">{f.label}</Label>
                    <Switch id={id} checked={!!form[f.key]} onCheckedChange={(v) => set(f.key, v)} />
                  </div>
                )
              }
              const icon = f.key === 'channel' ? Hash : f.key === 'calendar' ? CalendarCheck : f.key === 'sync_direction' ? ArrowLeftRight : null
              return (
                <Field key={f.key} label={<span className="flex items-center gap-1.5">{icon && (() => { const I = icon; return <I className="size-3.5 text-muted-foreground" /> })()}{f.label}</span>} htmlFor={id} hint={f.hint}>
                  {f.type === 'select'
                    ? <Select id={id} value={String(form[f.key] ?? f.default)} onValueChange={(v) => set(f.key, v)} options={f.options ?? []} />
                    : <Input id={id} value={String(form[f.key] ?? '')} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />}
                </Field>
              )
            })}
            {def.provider === 'slack' && (
              <Button variant="soft" size="sm" disabled={!connected} onClick={() => toast.success(`Test notification sent to ${form.channel || '#leads'}`, { description: 'Check Slack — it should arrive within a few seconds.' })}>
                <Send /> Send test notification
              </Button>
            )}
          </section>

          {/* CRM field mapping */}
          {isCrm && (
            <section className="space-y-3">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">Field mapping</h3>
                  <p className="text-xs text-muted-foreground">
                    {direction === 'two-way' ? 'Changes flow both ways; the most recent edit wins.' : direction.startsWith('to-') ? `AmarSocialChat values overwrite ${def.name}.` : `${def.name} values overwrite AmarSocialChat.`}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => set('field_map', defaultMapping(def.provider))}>Reset</Button>
              </div>
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[420px] text-sm">
                  <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Sync</th>
                      <th className="px-3 py-2 font-medium">AmarSocialChat</th>
                      <th className="px-1 py-2" aria-hidden />
                      <th className="px-3 py-2 font-medium">{def.name} property</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mapping.map((m, i) => {
                      const local = CRM_LOCAL_FIELDS.find((f) => f.value === m.local)
                      return (
                        <tr key={m.local} className="border-t border-border/70">
                          <td className="px-3 py-1.5"><Switch checked={m.enabled} onCheckedChange={(v) => setMap(i, { enabled: v })} aria-label={`Sync ${local?.label ?? m.local}`} /></td>
                          <td className="px-3 py-1.5 font-medium">{local?.label ?? m.local}</td>
                          <td className="px-1 py-1.5 text-muted-foreground"><ArrowLeftRight className="size-3.5" /></td>
                          <td className="px-3 py-1.5">
                            <Select
                              aria-label={`${def.name} property for ${local?.label ?? m.local}`}
                              value={m.remote}
                              disabled={!m.enabled}
                              onValueChange={(v) => setMap(i, { remote: v })}
                              triggerClassName="h-8 font-mono text-xs"
                              options={(CRM_REMOTE_FIELDS[def.provider] ?? [m.remote]).map((r) => ({ value: r, label: r }))}
                            />
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">{def.docsHint} <Badge variant="muted">{mapping.filter((m) => m.enabled).length} of {mapping.length} fields</Badge></p>
            </section>
          )}

          <Separator />
          <div className="flex flex-wrap items-center gap-2">
            <Guarded>{(d) => <Button variant="ghost" className="text-danger" disabled={d} onClick={onDisconnect}><Unplug /> Disconnect</Button>}</Guarded>
            <div className="ml-auto flex gap-2">
              <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Guarded>{(d) => <Button disabled={d} loading={update.isPending && !syncing} onClick={save}>Save settings</Button>}</Guarded>
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function Stat({ label, value, tone }: { label: string; value: number; tone: 'success' | 'warning' | 'danger' }) {
  const dot = { success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger' }[tone]
  return (
    <div className="rounded-lg bg-surface px-3 py-2 shadow-soft">
      <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground"><span className={`size-1.5 rounded-full ${dot}`} />{label}</div>
      <div className="mt-0.5 text-base font-semibold tabular-nums">{fmt.number(value)}</div>
    </div>
  )
}
