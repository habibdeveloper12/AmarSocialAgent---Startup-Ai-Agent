import { Pencil, Plus, Search, Tag as TagIcon, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type * as React from 'react'
import { roleAtLeast } from '@shared/rls.ts'
import type { Tag } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useInsert, useList, useRemove, useUpdate } from '@/data/hooks'
import { CardGridSkeleton, EmptyState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Field, Input } from '@/components/ui/primitives'
import { ConfirmDialog, Gate, SWATCHES, SectionCard, SwatchPicker, roleHint } from './shared'

type Form = { id: string | null; name: string; colour: string }

export function TagChip({ name, colour }: { name: string; colour: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium">
      <span className="size-2.5 rounded-full" style={{ background: colour }} aria-hidden />
      {name}
    </span>
  )
}

export function Tags() {
  const { role } = useWorkspace()
  const allowed = roleAtLeast(role, 'manager')
  const hint = roleHint('manager')
  const q = useList('tags', { order: [{ column: 'name' }] })
  const insert = useInsert('tags', { success: 'Tag created' })
  const update = useUpdate('tags', { success: 'Tag updated' })
  const remove = useRemove('tags', { success: 'Tag deleted' })
  const [search, setSearch] = useState('')
  const [form, setForm] = useState<Form | null>(null)
  const [deleting, setDeleting] = useState<Tag | null>(null)

  const rows = (q.data ?? []).filter((t) => !search.trim() || t.name.includes(search.trim().toLowerCase()))
  const name = form ? form.name.trim().toLowerCase().replace(/\s+/g, '-') : ''
  const clash = !!form && (q.data ?? []).some((t) => t.name === name && t.id !== form.id)
  const valid = !!form && name.length > 0 && !clash

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form || !valid) return
    const done = { onSuccess: () => setForm(null) }
    if (form.id) update.mutate({ id: form.id, patch: { name, colour: form.colour } }, done)
    else insert.mutate({ name, colour: form.colour }, done)
  }

  const newBtn = <Gate allowed={allowed} hint={hint}><Button size="sm" disabled={!allowed} onClick={() => setForm({ id: null, name: '', colour: SWATCHES[(q.data?.length ?? 0) % SWATCHES.length].value })}><Plus /> New tag</Button></Gate>

  return (
    <SectionCard title="Tags" description="Label contacts and conversations for filtering, automation and reporting." actions={newBtn}>
      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tags" className="pl-9" aria-label="Search tags" />
      </div>
      {q.isLoading ? (
        <CardGridSkeleton count={6} />
      ) : !rows.length ? (
        <EmptyState
          compact
          icon={TagIcon}
          title={q.data?.length ? 'No tags match' : 'No tags yet'}
          description={q.data?.length ? 'Try another search term.' : 'Create tags like “vip” or “new-lead” to organise contacts.'}
          action={q.data?.length ? <Button size="sm" variant="outline" onClick={() => setSearch('')}>Clear search</Button> : newBtn}
        />
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2">
              <TagChip name={t.name} colour={t.colour} />
              <div className="flex gap-0.5">
                <Gate allowed={allowed} hint={hint}>
                  <Button variant="ghost" size="icon-sm" aria-label={`Edit tag ${t.name}`} disabled={!allowed} onClick={() => setForm({ id: t.id, name: t.name, colour: t.colour })}><Pencil /></Button>
                </Gate>
                <Gate allowed={allowed} hint={hint}>
                  <Button variant="ghost" size="icon-sm" aria-label={`Delete tag ${t.name}`} disabled={!allowed} onClick={() => setDeleting(t)}><Trash2 /></Button>
                </Gate>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!form} onOpenChange={(v) => !v && setForm(null)}>
        <DialogContent title={form?.id ? 'Edit tag' : 'New tag'} size="sm">
          {form && (
            <form onSubmit={save}>
              <DialogBody>
                <Field label="Name" htmlFor="tag-name" hint={clash ? 'A tag with this name already exists.' : 'Lowercase; spaces become dashes.'}>
                  <Input id="tag-name" autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. vip" aria-invalid={clash} />
                </Field>
                <div className="space-y-1.5">
                  <div className="text-[13px] font-medium">Colour</div>
                  <SwatchPicker value={form.colour} onChange={(colour) => setForm({ ...form, colour })} label="Tag colour" />
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">Preview <TagChip name={name || 'tag-name'} colour={form.colour} /></div>
              </DialogBody>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
                <Button type="submit" disabled={!valid} loading={insert.isPending || update.isPending}>{form.id ? 'Save tag' : 'Create tag'}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={`Delete tag “${deleting?.name}”?`}
        description="Existing contacts keep the label text, but it won’t appear in tag pickers or filters."
        confirmLabel="Delete tag"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </SectionCard>
  )
}
