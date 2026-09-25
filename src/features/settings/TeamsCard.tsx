import { Pencil, Plus, Trash2, UsersRound } from 'lucide-react'
import { useState } from 'react'
import type * as React from 'react'
import type { Team } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useInsert, useList, useRemove, useUpdate } from '@/data/hooks'
import { CardGridSkeleton, EmptyState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Avatar, Checkbox } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Field, Input, Textarea } from '@/components/ui/primitives'
import { permissionHint } from '@/lib/permissions'
import { ConfirmDialog, Gate, SectionCard } from './shared'

type Editing = { id: string | null; name: string; description: string; member_ids: string[] } | null

export function TeamsCard() {
  const { can, members } = useWorkspace()
  const canManage = can('team.manage')
  const teamsQ = useList('teams', { order: [{ column: 'name' }] })
  const insert = useInsert('teams', { success: 'Team created' })
  const update = useUpdate('teams', { success: 'Team updated' })
  const remove = useRemove('teams', { success: 'Team deleted' })
  const [editing, setEditing] = useState<Editing>(null)
  const [deleting, setDeleting] = useState<Team | null>(null)
  const active = members.filter((m) => m.status === 'active' && m.profile)

  const openNew = () => setEditing({ id: null, name: '', description: '', member_ids: [] })
  const save = (e: React.FormEvent) => {
    e.preventDefault()
    if (!editing || !editing.name.trim()) return
    const row = { name: editing.name.trim(), description: editing.description.trim() || null, member_ids: editing.member_ids }
    const done = { onSuccess: () => setEditing(null) }
    if (editing.id) update.mutate({ id: editing.id, patch: row }, done)
    else insert.mutate(row, done)
  }

  const newBtn = <Button size="sm" variant="outline" onClick={openNew} disabled={!canManage}><Plus /> New team</Button>
  const gatedNew = <Gate allowed={canManage} hint={permissionHint('team.manage')}>{newBtn}</Gate>

  return (
    <SectionCard title="Teams" description="Group teammates for routing and assignment rules." actions={gatedNew}>
      {teamsQ.isLoading ? (
        <CardGridSkeleton count={2} className="xl:grid-cols-2" />
      ) : !teamsQ.data?.length ? (
        <EmptyState compact icon={UsersRound} title="No teams yet" description="Create teams like Sales or Support to route conversations to the right people." action={gatedNew} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {teamsQ.data.map((t) => {
            const people = t.member_ids.map((id) => members.find((m) => m.user_id === id)?.profile).filter(Boolean)
            return (
              <div key={t.id} className="flex flex-col gap-3 rounded-xl border border-border p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold">{t.name}</div>
                    <p className="mt-0.5 text-xs text-muted-foreground">{t.description || 'No description'}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Gate allowed={canManage} hint={permissionHint('team.manage')}>
                      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${t.name}`} disabled={!canManage} onClick={() => setEditing({ id: t.id, name: t.name, description: t.description ?? '', member_ids: [...t.member_ids] })}><Pencil /></Button>
                    </Gate>
                    <Gate allowed={canManage} hint={permissionHint('team.manage')}>
                      <Button variant="ghost" size="icon-sm" aria-label={`Delete ${t.name}`} disabled={!canManage} onClick={() => setDeleting(t)}><Trash2 /></Button>
                    </Gate>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex -space-x-2">
                    {people.slice(0, 5).map((p) => <Avatar key={p!.id} name={p!.full_name} src={p!.avatar_url} size={28} ring />)}
                  </div>
                  <span className="text-xs text-muted-foreground">{people.length} member{people.length === 1 ? '' : 's'}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent title={editing?.id ? 'Edit team' : 'New team'} size="md">
          {editing && (
            <form onSubmit={save}>
              <DialogBody>
                <Field label="Team name" htmlFor="team-name">
                  <Input id="team-name" autoFocus value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="e.g. Sales" />
                </Field>
                <Field label="Description" htmlFor="team-desc">
                  <Textarea id="team-desc" value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="min-h-[64px]" placeholder="What does this team handle?" />
                </Field>
                <fieldset className="space-y-1.5">
                  <legend className="mb-1.5 text-[13px] font-medium">Members</legend>
                  <div className="max-h-56 divide-y divide-border/70 overflow-y-auto rounded-xl border border-border">
                    {active.map((m) => {
                      const checked = editing.member_ids.includes(m.user_id)
                      return (
                        <label key={m.id} className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted/50">
                          <Checkbox checked={checked} onCheckedChange={(v) => setEditing({ ...editing, member_ids: v ? [...editing.member_ids, m.user_id] : editing.member_ids.filter((x) => x !== m.user_id) })} aria-label={m.profile!.full_name} />
                          <Avatar name={m.profile!.full_name} size={26} />
                          <span className="flex-1 text-sm">{m.profile!.full_name}</span>
                          <span className="text-xs capitalize text-muted-foreground">{m.role}</span>
                        </label>
                      )
                    })}
                  </div>
                </fieldset>
              </DialogBody>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                <Button type="submit" disabled={!editing.name.trim()} loading={insert.isPending || update.isPending}>{editing.id ? 'Save team' : 'Create team'}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="Members stay in the workspace; routing rules that target this team will need updating."
        confirmLabel="Delete team"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </SectionCard>
  )
}
