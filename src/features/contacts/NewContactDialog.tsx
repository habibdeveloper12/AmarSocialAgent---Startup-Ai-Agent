import { UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { LeadStatus } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Field, Input } from '@/components/ui/primitives'
import { useInsert, useList } from '@/data/hooks'
import { cn } from '@/lib/utils'
import { LEAD_STATUSES, SOURCES, blankContact, sourceLabel } from './lib'

export function NewContactDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { members, user } = useWorkspace()
  const navigate = useNavigate()
  const tags = useList('tags', { order: [{ column: 'name' }] }, { enabled: open })
  const insert = useInsert('contacts', { success: 'Contact created' })
  const [form, setForm] = useState({ name: '', email: '', phone: '', company: '', city: '', lead_status: 'new' as LeadStatus, owner_id: user?.id ?? 'none', source: 'manual', tags: [] as string[] })
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    if (open) {
      setForm({ name: '', email: '', phone: '', company: '', city: '', lead_status: 'new', owner_id: user?.id ?? 'none', source: 'manual', tags: [] })
      setTouched(false)
    }
  }, [open, user?.id])

  const emailInvalid = !!form.email && !/^\S+@\S+\.\S+$/.test(form.email)
  const nameMissing = !form.name.trim()
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))

  const submit = () => {
    setTouched(true)
    if (nameMissing || emailInvalid) return
    insert.mutate(
      {
        ...blankContact(),
        name: form.name.trim(), email: form.email.trim() || null, phone: form.phone.trim() || null, company: form.company.trim() || null, city: form.city.trim() || null,
        lead_status: form.lead_status, owner_id: form.owner_id === 'none' ? null : form.owner_id, source: form.source, tags: form.tags, last_seen_at: new Date().toISOString(),
      },
      {
        onSuccess: ([row]) => {
          onOpenChange(false)
          if (row) navigate(`/contacts/${row.id}`)
        },
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" title="New contact" description="Add a lead or customer manually. Channel identities are linked automatically when they message you.">
        <DialogBody>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name *" htmlFor="nc-name" hint={touched && nameMissing ? <span className="text-danger">A name is required</span> : undefined} className="sm:col-span-2">
              <Input id="nc-name" autoFocus value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Olivia Harris" />
            </Field>
            <Field label="Email" htmlFor="nc-email" hint={touched && emailInvalid ? <span className="text-danger">Enter a valid email address</span> : undefined}>
              <Input id="nc-email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="olivia@example.com" />
            </Field>
            <Field label="Mobile" htmlFor="nc-phone">
              <Input id="nc-phone" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+61 412 345 678" />
            </Field>
            <Field label="Company" htmlFor="nc-company">
              <Input id="nc-company" value={form.company} onChange={(e) => set('company', e.target.value)} />
            </Field>
            <Field label="City / suburb" htmlFor="nc-city">
              <Input id="nc-city" value={form.city} onChange={(e) => set('city', e.target.value)} placeholder="Surry Hills" />
            </Field>
            <Field label="Lead status">
              <Select aria-label="Lead status" value={form.lead_status} onValueChange={(v) => set('lead_status', v as LeadStatus)} options={LEAD_STATUSES} />
            </Field>
            <Field label="Owner">
              <Select aria-label="Owner" value={form.owner_id} onValueChange={(v) => set('owner_id', v)} options={[{ value: 'none', label: 'Unassigned' }, ...members.filter((m) => m.role !== 'viewer').map((m) => ({ value: m.user_id, label: m.profile?.full_name ?? 'Member' }))]} />
            </Field>
            <Field label="Source">
              <Select aria-label="Source" value={form.source} onValueChange={(v) => set('source', v)} options={SOURCES.map((s) => ({ value: s, label: sourceLabel(s) }))} />
            </Field>
            <Field label="Tags" className="sm:col-span-2">
              <div className="flex flex-wrap gap-1.5">
                {(tags.data ?? []).map((t) => {
                  const on = form.tags.includes(t.name)
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set('tags', on ? form.tags.filter((x) => x !== t.name) : [...form.tags, t.name])}
                      className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition', on ? 'border-primary bg-primary-soft' : 'border-border hover:bg-muted')}
                    >
                      <span className="size-2 rounded-full" style={{ background: t.colour }} />
                      {t.name}
                    </button>
                  )
                })}
              </div>
            </Field>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} loading={insert.isPending}><UserPlus /> Create contact</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
