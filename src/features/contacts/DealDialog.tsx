import { Briefcase } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Contact, Pipeline } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Field, Input } from '@/components/ui/primitives'
import { useInsert, useList } from '@/data/hooks'
import { f } from '@shared/db.ts'

export function DealDialog({
  open, onOpenChange, pipeline, contacts, stageId, contactId,
}: { open: boolean; onOpenChange: (o: boolean) => void; pipeline: Pipeline | undefined; contacts: Contact[]; stageId?: string; contactId?: string }) {
  const { members, user } = useWorkspace()
  const deals = useList('deals', { filters: [f.eq('pipeline_id', pipeline?.id ?? '')] }, { enabled: open && !!pipeline })
  const insert = useInsert('deals', { success: 'Deal added' })
  const blank = () => ({ title: '', contact_id: contactId ?? '', value: '', stage_id: stageId ?? pipeline?.stages[0]?.id ?? '', owner_id: user?.id ?? '', expected_close: '' })
  const [form, setForm] = useState(blank)
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    if (open) {
      setForm(blank())
      setTouched(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, stageId, contactId, pipeline?.id])

  const set = <K extends keyof typeof form>(k: K, v: string) => setForm((x) => ({ ...x, [k]: v }))
  const invalid = !form.title.trim() || !form.contact_id || !form.stage_id

  const submit = () => {
    setTouched(true)
    if (invalid || !pipeline) return
    const inStage = (deals.data ?? []).filter((d) => d.stage_id === form.stage_id)
    insert.mutate(
      {
        pipeline_id: pipeline.id, stage_id: form.stage_id, contact_id: form.contact_id, title: form.title.trim(), value: Number(form.value) || 0,
        owner_id: form.owner_id || null, expected_close: form.expected_close || null, position: inStage.length ? Math.max(...inStage.map((d) => d.position)) + 1 : 0,
      },
      { onSuccess: () => onOpenChange(false) },
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md" title="Add deal" description={pipeline ? `Adds an opportunity to ${pipeline.name}.` : undefined}>
        <DialogBody>
          <Field label="Deal title *" htmlFor="deal-title" hint={touched && !form.title.trim() ? <span className="text-danger">Give the deal a title</span> : undefined}>
            <Input id="deal-title" autoFocus value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Invisalign — Olivia" />
          </Field>
          <Field label="Contact *" hint={touched && !form.contact_id ? <span className="text-danger">Choose a contact</span> : undefined}>
            <Select aria-label="Contact" value={form.contact_id || undefined} onValueChange={(v) => set('contact_id', v)} placeholder="Choose a contact" options={contacts.map((c) => ({ value: c.id, label: c.name }))} disabled={!!contactId} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Value (AUD)" htmlFor="deal-value">
              <Input id="deal-value" type="number" min={0} inputMode="decimal" value={form.value} onChange={(e) => set('value', e.target.value)} placeholder="0" />
            </Field>
            <Field label="Stage">
              <Select aria-label="Stage" value={form.stage_id} onValueChange={(v) => set('stage_id', v)} options={(pipeline?.stages ?? []).map((s) => ({ value: s.id, label: s.name }))} />
            </Field>
            <Field label="Owner">
              <Select aria-label="Owner" value={form.owner_id || 'none'} onValueChange={(v) => set('owner_id', v === 'none' ? '' : v)} options={[{ value: 'none', label: 'Unassigned' }, ...members.filter((m) => m.role !== 'viewer').map((m) => ({ value: m.user_id, label: m.profile?.full_name ?? 'Member' }))]} />
            </Field>
            <Field label="Expected close" htmlFor="deal-close">
              <Input id="deal-close" type="date" value={form.expected_close} onChange={(e) => set('expected_close', e.target.value)} />
            </Field>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} loading={insert.isPending}><Briefcase /> Add deal</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
