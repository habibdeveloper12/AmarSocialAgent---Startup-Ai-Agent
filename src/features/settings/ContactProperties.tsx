import { Calendar, Hash, List, Pencil, Plus, SlidersHorizontal, ToggleLeft, Trash2, Type, X } from 'lucide-react'
import { useState } from 'react'
import type * as React from 'react'
import type { ContactProperty } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useInsert, useList, useRemove, useUpdate } from '@/data/hooks'
import { EmptyState, ListSkeleton } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Badge, Field, Input } from '@/components/ui/primitives'
import { permissionHint } from '@/lib/permissions'
import { ConfirmDialog, Gate, SectionCard } from './shared'

const TYPES: { value: ContactProperty['type']; label: string; icon: typeof Type }[] = [
  { value: 'text', label: 'Text', icon: Type },
  { value: 'number', label: 'Number', icon: Hash },
  { value: 'select', label: 'Dropdown', icon: List },
  { value: 'date', label: 'Date', icon: Calendar },
  { value: 'boolean', label: 'Yes / no', icon: ToggleLeft },
]

type Form = { id: string | null; key: string; label: string; type: ContactProperty['type']; options: string[]; optionDraft: string; keyTouched: boolean }

const toKey = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

export function ContactProperties() {
  const { can } = useWorkspace()
  const allowed = can('settings.manage')
  const hint = permissionHint('settings.manage')
  const q = useList('contact_properties', { order: [{ column: 'label' }] })
  const insert = useInsert('contact_properties', { success: 'Property created' })
  const update = useUpdate('contact_properties', { success: 'Property updated' })
  const remove = useRemove('contact_properties', { success: 'Property deleted' })
  const [form, setForm] = useState<Form | null>(null)
  const [deleting, setDeleting] = useState<ContactProperty | null>(null)

  const key = form ? toKey(form.key) : ''
  const clash = !!form && (q.data ?? []).some((p) => p.key === key && p.id !== form.id)
  const valid = !!form && form.label.trim() && key && !clash && (form.type !== 'select' || form.options.length > 0)

  const addOption = () => {
    if (!form) return
    const o = form.optionDraft.trim()
    if (!o || form.options.includes(o)) return setForm({ ...form, optionDraft: '' })
    setForm({ ...form, options: [...form.options, o], optionDraft: '' })
  }

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form || !valid) return
    const row = { key, label: form.label.trim(), type: form.type, options: form.type === 'select' ? form.options : [] }
    const done = { onSuccess: () => setForm(null) }
    if (form.id) update.mutate({ id: form.id, patch: row }, done)
    else insert.mutate(row, done)
  }

  const newBtn = <Gate allowed={allowed} hint={hint}><Button size="sm" disabled={!allowed} onClick={() => setForm({ id: null, key: '', label: '', type: 'text', options: [], optionDraft: '', keyTouched: false })}><Plus /> New property</Button></Gate>

  return (
    <SectionCard title="Custom contact properties" description="Extra fields captured on contacts — by your team, AI agents and lead forms." actions={newBtn} bodyClassName="px-0 pb-0">
      {q.isLoading ? (
        <ListSkeleton rows={4} className="px-5 pb-5" />
      ) : !q.data?.length ? (
        <EmptyState compact icon={SlidersHorizontal} title="No custom properties yet" description="Add fields like “Health fund” or “Property type” to qualify leads." action={newBtn} />
      ) : (
        <div className="overflow-x-auto border-t border-border/70">
          <table className="w-full min-w-[600px] text-sm">
            <thead>
              <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <th className="px-5 py-2.5 font-semibold">Label</th>
                <th className="px-3 py-2.5 font-semibold">Key</th>
                <th className="px-3 py-2.5 font-semibold">Type</th>
                <th className="px-3 py-2.5 font-semibold">Options</th>
                <th className="px-5 py-2.5"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {q.data.map((p) => {
                const t = TYPES.find((x) => x.value === p.type) ?? TYPES[0]
                return (
                  <tr key={p.id} className="hover:bg-muted/40">
                    <td className="px-5 py-3 font-medium">{p.label}</td>
                    <td className="px-3 py-3"><code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs">{p.key}</code></td>
                    <td className="px-3 py-3"><span className="inline-flex items-center gap-1.5"><t.icon className="size-3.5 text-muted-foreground" />{t.label}</span></td>
                    <td className="px-3 py-3">
                      <div className="flex max-w-72 flex-wrap gap-1">{p.options.length ? p.options.map((o) => <Badge key={o} variant="outline">{o}</Badge>) : <span className="text-muted-foreground">—</span>}</div>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      <Gate allowed={allowed} hint={hint}>
                        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${p.label}`} disabled={!allowed} onClick={() => setForm({ id: p.id, key: p.key, label: p.label, type: p.type, options: [...p.options], optionDraft: '', keyTouched: true })}><Pencil /></Button>
                      </Gate>
                      <Gate allowed={allowed} hint={hint}>
                        <Button variant="ghost" size="icon-sm" aria-label={`Delete ${p.label}`} disabled={!allowed} onClick={() => setDeleting(p)}><Trash2 /></Button>
                      </Gate>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={!!form} onOpenChange={(v) => !v && setForm(null)}>
        <DialogContent title={form?.id ? 'Edit property' : 'New contact property'} size="md">
          {form && (
            <form onSubmit={save}>
              <DialogBody>
                <Field label="Label" htmlFor="cp-label">
                  <Input id="cp-label" autoFocus value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value, key: form.keyTouched ? form.key : toKey(e.target.value) })} placeholder="e.g. Health fund" />
                </Field>
                <Field label="Key" htmlFor="cp-key" hint={clash ? 'Another property already uses this key.' : 'Used in the API, imports and {{variables}}.'}>
                  <Input id="cp-key" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value, keyTouched: true })} onBlur={() => setForm({ ...form, key })} className="font-mono" aria-invalid={clash} />
                </Field>
                <Field label="Type" htmlFor="cp-type">
                  <Select id="cp-type" aria-label="Property type" value={form.type} onValueChange={(v) => setForm({ ...form, type: v as ContactProperty['type'] })} options={TYPES.map((t) => ({ value: t.value, label: t.label }))} />
                </Field>
                {form.type === 'select' && (
                  <div className="space-y-1.5">
                    <label htmlFor="cp-option" className="text-[13px] font-medium">Options</label>
                    <div className="flex gap-2">
                      <Input id="cp-option" value={form.optionDraft} onChange={(e) => setForm({ ...form, optionDraft: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOption() } }} placeholder="Type an option and press Enter" />
                      <Button type="button" variant="outline" onClick={addOption}>Add</Button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {form.options.map((o) => (
                        <span key={o} className="inline-flex items-center gap-1 rounded-full bg-muted py-0.5 pl-2.5 pr-1 text-xs font-medium">
                          {o}
                          <button type="button" aria-label={`Remove option ${o}`} onClick={() => setForm({ ...form, options: form.options.filter((x) => x !== o) })} className="rounded-full p-0.5 hover:bg-surface"><X className="size-3" /></button>
                        </span>
                      ))}
                      {!form.options.length && <span className="text-xs text-muted-foreground">Add at least one option.</span>}
                    </div>
                  </div>
                )}
              </DialogBody>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
                <Button type="submit" disabled={!valid} loading={insert.isPending || update.isPending}>{form.id ? 'Save property' : 'Create property'}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={`Delete “${deleting?.label}”?`}
        description="Values saved on contacts for this property will no longer be shown."
        confirmLabel="Delete property"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </SectionCard>
  )
}
