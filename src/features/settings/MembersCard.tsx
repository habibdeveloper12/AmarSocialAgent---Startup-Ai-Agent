import { MoreHorizontal, Search, ShieldOff, Trash2, UserCheck, UserPlus, Users, Send } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import type { Role } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useList, useRemove, useUpdate } from '@/data/hooks'
import { EmptyState, ListSkeleton, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Avatar, Select } from '@/components/ui/form-controls'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Tooltip } from '@/components/ui/overlays'
import { Badge, Input } from '@/components/ui/primitives'
import { ROLES, permissionHint } from '@/lib/permissions'
import { fmt } from '@/lib/utils'
import { InviteDialog } from './InviteDialog'
import { ConfirmDialog, Gate, SectionCard } from './shared'

type Confirm = { kind: 'remove' | 'deactivate'; memberId: string; name: string } | null

export function MembersCard() {
  const { members, can, role: myRole, user, loadingWorkspace } = useWorkspace()
  const canManage = can('team.manage')
  const teamsQ = useList('teams', { order: [{ column: 'name' }] })
  const update = useUpdate('workspace_members')
  const remove = useRemove('workspace_members', { success: 'Member removed' })
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [inviteOpen, setInviteOpen] = useState(false)
  const [confirm, setConfirm] = useState<Confirm>(null)

  const rows = useMemo(
    () =>
      members.map((m) => ({
        ...m,
        name: m.profile?.full_name ?? 'Invited member',
        email: m.profile?.email ?? '',
        teams: (teamsQ.data ?? []).filter((t) => t.member_ids.includes(m.user_id)),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [members, teamsQ.data],
  )
  const ownerCount = rows.filter((m) => m.role === 'owner' && m.status === 'active').length
  const filtered = rows
    .filter((m) => roleFilter === 'all' || m.role === roleFilter)
    .filter((m) => !search.trim() || `${m.name} ${m.email}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => ROLES.findIndex((r) => r.value === a.role) - ROLES.findIndex((r) => r.value === b.role) || a.name.localeCompare(b.name))

  /** Why this member's role/status can't be changed by me (null = allowed). */
  const lockReason = (m: (typeof rows)[number]): string | null => {
    if (!canManage) return permissionHint('team.manage')
    if (m.user_id === user?.id) return 'You can’t change your own role or access'
    if (m.role === 'owner' && myRole !== 'owner') return 'Only owners can change another owner'
    if (m.role === 'owner' && ownerCount <= 1) return 'A workspace needs at least one active owner'
    return null
  }

  const changeRole = (id: string, role: Role, name: string) =>
    update.mutate({ id, patch: { role } }, { onSuccess: () => toast.success(`${name} is now ${ROLES.find((r) => r.value === role)?.label}`) })

  const runConfirm = () => {
    if (!confirm) return
    if (confirm.kind === 'remove') remove.mutate(confirm.memberId, { onSuccess: () => setConfirm(null) })
    else
      update.mutate(
        { id: confirm.memberId, patch: { status: 'suspended' } },
        { onSuccess: () => { toast.success(`${confirm.name} has been deactivated`); setConfirm(null) } },
      )
  }

  const inviteBtn = <Button size="sm" onClick={() => setInviteOpen(true)} disabled={!canManage}><UserPlus /> Invite member</Button>

  return (
    <SectionCard
      title="Team members"
      description={`${rows.filter((m) => m.status === 'active').length} active · ${rows.filter((m) => m.status === 'invited').length} pending invites`}
      actions={<Gate allowed={canManage} hint={permissionHint('team.manage')}>{inviteBtn}</Gate>}
      bodyClassName="px-0 pb-0"
    >
      <div className="flex flex-col gap-2 px-5 pb-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or email" className="pl-9" aria-label="Search members" />
        </div>
        <Select value={roleFilter} onValueChange={setRoleFilter} className="sm:w-44" aria-label="Filter by role" options={[{ value: 'all', label: 'All roles' }, ...ROLES.map((r) => ({ value: r.value, label: r.label }))]} />
      </div>

      {loadingWorkspace && !rows.length ? (
        <ListSkeleton rows={5} className="px-5 pb-5" />
      ) : !filtered.length ? (
        <EmptyState
          compact
          icon={Users}
          title={rows.length ? 'No members match' : 'No team members yet'}
          description={rows.length ? 'Try a different name or role filter.' : 'Invite teammates to share the inbox, AI agents and reporting.'}
          action={rows.length ? <Button variant="outline" size="sm" onClick={() => { setSearch(''); setRoleFilter('all') }}>Clear filters</Button> : <Gate allowed={canManage} hint={permissionHint('team.manage')}>{inviteBtn}</Gate>}
        />
      ) : (
        <div className="overflow-x-auto border-t border-border/70">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <th className="px-5 py-2.5 font-semibold">Member</th>
                <th className="px-3 py-2.5 font-semibold">Role</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="px-3 py-2.5 font-semibold">Teams</th>
                <th className="px-3 py-2.5 font-semibold">Last active</th>
                <th className="px-5 py-2.5"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {filtered.map((m) => {
                const reason = lockReason(m)
                const roleSelect = (
                  <Select
                    value={m.role}
                    onValueChange={(v) => changeRole(m.id, v as Role, m.name)}
                    disabled={!!reason || update.isPending}
                    className="h-9 w-32"
                    aria-label={`Role for ${m.name}`}
                    options={ROLES.map((r) => ({ value: r.value, label: r.label, disabled: r.value === 'owner' && myRole !== 'owner' }))}
                  />
                )
                return (
                  <tr key={m.id} className="hover:bg-muted/40">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={m.name} src={m.profile?.avatar_url} size={36} />
                        <div className="min-w-0 max-w-56">
                          <div className="flex items-center gap-1.5 font-medium">
                            <span className="truncate">{m.name}</span>
                            {m.user_id === user?.id && <Badge variant="muted">You</Badge>}
                          </div>
                          <div className="truncate text-xs text-muted-foreground" title={m.email}>{m.profile ? m.email : 'Awaiting acceptance'}</div>
                          {m.profile?.title && <div className="truncate text-xs text-muted-foreground">{m.profile.title}</div>}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">{reason ? <Tooltip content={reason}><span tabIndex={0} className="inline-flex rounded-[10px]">{roleSelect}</span></Tooltip> : roleSelect}</td>
                    <td className="px-3 py-3"><StatusBadge status={m.status} label={m.status === 'suspended' ? 'Deactivated' : undefined} /></td>
                    <td className="px-3 py-3">
                      <div className="flex max-w-40 flex-wrap gap-1">
                        {m.teams.length ? m.teams.map((t) => <Badge key={t.id} variant="outline">{t.name}</Badge>) : <span className="text-muted-foreground">—</span>}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{m.status === 'invited' ? 'Invite pending' : fmt.relative(m.last_active_at)}</td>
                    <td className="px-5 py-3 text-right">
                      <DropdownMenu>
                        <Gate allowed={!reason} hint={reason ?? ''}>
                          <DropdownMenuTrigger asChild disabled={!!reason}>
                            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${m.name}`} disabled={!!reason}><MoreHorizontal /></Button>
                          </DropdownMenuTrigger>
                        </Gate>
                        <DropdownMenuContent>
                          {m.status === 'invited' && (
                            <DropdownMenuItem onSelect={() => toast.success(`Invitation re-sent to ${m.email || m.name}`)}><Send /> Resend invite</DropdownMenuItem>
                          )}
                          {m.status === 'active' && (
                            <DropdownMenuItem onSelect={() => setConfirm({ kind: 'deactivate', memberId: m.id, name: m.name })}><ShieldOff /> Deactivate</DropdownMenuItem>
                          )}
                          {m.status === 'suspended' && (
                            <DropdownMenuItem onSelect={() => update.mutate({ id: m.id, patch: { status: 'active' } }, { onSuccess: () => toast.success(`${m.name} has been reactivated`) })}><UserCheck /> Reactivate</DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem destructive onSelect={() => setConfirm({ kind: 'remove', memberId: m.id, name: m.name })}><Trash2 /> {m.status === 'invited' ? 'Cancel invite' : 'Remove from workspace'}</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} existingEmails={rows.map((r) => r.email.toLowerCase()).filter(Boolean)} />
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={confirm?.kind === 'remove' ? `Remove ${confirm?.name}?` : `Deactivate ${confirm?.name}?`}
        description={
          confirm?.kind === 'remove'
            ? 'They’ll lose access to this workspace immediately. Conversations assigned to them become unassigned. This can’t be undone.'
            : 'They’ll be signed out and can’t access this workspace until reactivated. Their history is kept.'
        }
        confirmLabel={confirm?.kind === 'remove' ? 'Remove member' : 'Deactivate'}
        destructive
        loading={remove.isPending || update.isPending}
        onConfirm={runConfirm}
      />
    </SectionCard>
  )
}
