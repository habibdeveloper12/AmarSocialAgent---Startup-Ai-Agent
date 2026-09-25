import { MessageSquareText, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import type * as React from 'react'
import { roleAtLeast } from '@shared/rls.ts'
import type { SavedReply } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useInsert, useList, useRemove, useUpdate } from '@/data/hooks'
import { EmptyState, ListSkeleton } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Field, Input, Kbd, Textarea } from '@/components/ui/primitives'
import { ConfirmDialog, Gate, SectionCard, roleHint } from './shared'

const VARIABLES = [
  { token: '{{first_name}}', label: 'First name' },
  { token: '{{last_name}}', label: 'Last name' },
  { token: '{{agent_name}}', label: 'Your name' },
  { token: '{{business_name}}', label: 'Business name' },
  { token: '{{business_hours}}', label: 'Business hours' },
]

type Form = { id: string | null; title: string; shortcut: string; body: string }

export function SavedReplies() {
  const { role, profile, workspace } = useWorkspace()
  const allowed = roleAtLeast(role, 'manager')
  const hint = roleHint('manager')
  const q = useList('saved_replies', { order: [{ column: 'title' }] })
  const insert = useInsert('saved_replies', { success: 'Saved reply created' })
  const update = useUpdate('saved_replies', { success: 'Saved reply updated' })
  const remove = useRemove('saved_replies', { success: 'Saved reply deleted' })
  const [search, setSearch] = useState('')
  const [form, setForm] = useState<Form | null>(null)
  const [deleting, setDeleting] = useState<SavedReply | null>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)

  const rows = (q.data ?? []).filter((r) => !search.trim() || `${r.title} ${r.shortcut} ${r.body}`.toLowerCase().includes(search.trim().toLowerCase()))
  const shortcut = form ? normaliseShortcut(form.shortcut) : ''
  const clash = !!form && (q.data ?? []).some((r) => r.shortcut === shortcut && r.id !== form.id)
  const valid = !!form && form.title.trim() && shortcut.length > 1 && form.body.trim() && !clash

  const insertVar = (token: string) => {
    if (!form) return
    const el = bodyRef.current
    const start = el?.selectionStart ?? form.body.length
    const end = el?.selectionEnd ?? form.body.length
    const body = form.body.slice(0, start) + token + form.body.slice(end)
    setForm({ ...form, body })
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(start + token.length, start + token.length) })
  }

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form || !valid) return
    const row = { title: form.title.trim(), shortcut, body: form.body.trim() }
    const done = { onSuccess: () => setForm(null) }
    if (form.id) update.mutate({ id: form.id, patch: row }, done)
    else insert.mutate(row, done)
  }

  const preview = (body: string) =>
    body
      .replace(/\{\{first_name\}\}/g, 'Sam')
      .replace(/\{\{last_name\}\}/g, 'Taylor')
      .replace(/\{\{agent_name\}\}/g, profile?.full_name.split(' ')[0] ?? 'Alex')
      .replace(/\{\{business_name\}\}/g, workspace.name)
      .replace(/\{\{business_hours\}\}/g, 'Mon–Fri 9am–5pm')

  const newBtn = <Gate allowed={allowed} hint={hint}><Button size="sm" onClick={() => setForm({ id: null, title: '', shortcut: '/', body: '' })} disabled={!allowed}><Plus /> New reply</Button></Gate>

  return (
    <SectionCard title="Saved replies" description={<>Reusable answers for the inbox. Type <Kbd>/</Kbd> followed by the shortcut in any reply box.</>} actions={newBtn} bodyClassName="px-0 pb-0">
      <div className="px-5 pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search saved replies" className="pl-9" aria-label="Search saved replies" />
        </div>
      </div>
      {q.isLoading ? (
        <ListSkeleton rows={4} className="px-5 pb-5" />
      ) : !rows.length ? (
        <EmptyState
          compact
          icon={MessageSquareText}
          title={q.data?.length ? 'No replies match' : 'No saved replies yet'}
          description={q.data?.length ? 'Try another search term.' : 'Save answers to common questions so your team can reply in seconds.'}
          action={q.data?.length ? <Button size="sm" variant="outline" onClick={() => setSearch('')}>Clear search</Button> : newBtn}
        />
      ) : (
        <ul className="divide-y divide-border/70 border-t border-border/70">
          {rows.map((r) => (
            <li key={r.id} className="flex items-start gap-3 px-5 py-3.5 hover:bg-muted/40">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{r.title}</span>
                  <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">{r.shortcut}</code>
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{r.body}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Gate allowed={allowed} hint={hint}>
                  <Button variant="ghost" size="icon-sm" aria-label={`Edit ${r.title}`} disabled={!allowed} onClick={() => setForm({ id: r.id, title: r.title, shortcut: r.shortcut, body: r.body })}><Pencil /></Button>
                </Gate>
                <Gate allowed={allowed} hint={hint}>
                  <Button variant="ghost" size="icon-sm" aria-label={`Delete ${r.title}`} disabled={!allowed} onClick={() => setDeleting(r)}><Trash2 /></Button>
                </Gate>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!form} onOpenChange={(v) => !v && setForm(null)}>
        <DialogContent title={form?.id ? 'Edit saved reply' : 'New saved reply'} size="lg">
          {form && (
            <form onSubmit={save}>
              <DialogBody>
                <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
                  <Field label="Title" htmlFor="sr-title">
                    <Input id="sr-title" autoFocus value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Opening hours" />
                  </Field>
                  <Field label="Shortcut" htmlFor="sr-shortcut" hint={clash ? 'Another reply already uses this shortcut.' : 'Letters, numbers and dashes.'}>
                    <Input id="sr-shortcut" value={form.shortcut} onChange={(e) => setForm({ ...form, shortcut: normaliseShortcut(e.target.value) })} className="font-mono" aria-invalid={clash} />
                  </Field>
                </div>
                <Field label="Message" htmlFor="sr-body">
                  <Textarea id="sr-body" ref={bodyRef} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className="min-h-[120px]" placeholder="Hi {{first_name}}, thanks for getting in touch…" />
                </Field>
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-muted-foreground">Insert a variable — replaced with the contact’s details when sent</div>
                  <div className="flex flex-wrap gap-1.5">
                    {VARIABLES.map((v) => (
                      <button key={v.token} type="button" onClick={() => insertVar(v.token)} className="rounded-lg border border-border bg-surface px-2 py-1 font-mono text-xs transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring" title={v.label}>
                        {v.token}
                      </button>
                    ))}
                  </div>
                </div>
                {form.body.trim() && (
                  <div className="rounded-xl bg-muted/60 p-3">
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Preview</div>
                    <p className="whitespace-pre-wrap text-sm">{preview(form.body)}</p>
                  </div>
                )}
              </DialogBody>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
                <Button type="submit" disabled={!valid} loading={insert.isPending || update.isPending}>{form.id ? 'Save reply' : 'Create reply'}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={`Delete “${deleting?.title}”?`}
        description="Your team will no longer be able to use this shortcut."
        confirmLabel="Delete reply"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </SectionCard>
  )
}

function normaliseShortcut(s: string) {
  return '/' + s.replace(/^\/+/, '').toLowerCase().replace(/[^a-z0-9-]/g, '')
}
