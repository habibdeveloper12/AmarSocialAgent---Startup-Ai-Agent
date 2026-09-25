import { LogOut, Monitor, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { f } from '@shared/db.ts'
import type { UserSession } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useInvoke, useList } from '@/data/hooks'
import { EmptyState, ListSkeleton } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/primitives'
import { fmt } from '@/lib/utils'
import { ConfirmDialog, SectionCard } from './shared'

export function SessionsCard() {
  const { user } = useWorkspace()
  const q = useList('user_sessions', { filters: [f.eq('user_id', user?.id ?? '')], order: [{ column: 'last_active_at', ascending: false }] }, { enabled: !!user })
  // user_sessions is service-managed, so revoking goes through the `team` server handler.
  const revokeOne = useInvoke<{ revoked: string }>('team', { invalidate: ['user_sessions', 'audit_logs'] })
  const [confirm, setConfirm] = useState<UserSession[] | null>(null)
  const [busy, setBusy] = useState(false)
  const sessions = q.data ?? []
  const others = sessions.filter((s) => !s.current)

  const revoke = async (list: UserSession[]) => {
    setBusy(true)
    try {
      for (const s of list) await revokeOne.mutateAsync({ action: 'revoke-session', sessionId: s.id })
      toast.success(list.length === 1 ? `Signed out ${list[0].device}` : `Signed out ${list.length} other sessions`)
      setConfirm(null)
    } catch {
      /* the hook already shows the error */
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionCard
      title="Active sessions"
      description="Devices currently signed in to your account. Sign out any you don’t recognise."
      actions={<Button size="sm" variant="outline" disabled={!others.length} onClick={() => setConfirm(others)}><LogOut /> Sign out all others</Button>}
      bodyClassName="px-0 pb-0"
    >
      {q.isLoading ? (
        <ListSkeleton rows={3} className="px-5 pb-5" />
      ) : !sessions.length ? (
        <EmptyState compact icon={Monitor} title="No other sessions" description="You’re only signed in here. Sessions appear when you sign in on another device." action={<Button size="sm" variant="outline" onClick={() => q.refetch()}>Refresh</Button>} />
      ) : (
        <ul className="divide-y divide-border/70 border-t border-border/70">
          {sessions.map((s) => {
            const Icon = /iphone|android|ipad|mobile/i.test(s.device) ? Smartphone : Monitor
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted"><Icon className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 font-medium">
                    {s.device}
                    {s.current && <Badge variant="success">This device</Badge>}
                  </div>
                  <div className="text-xs text-muted-foreground">{s.location} · {s.ip} · {s.current ? 'Active now' : `Last active ${fmt.relative(s.last_active_at)}`}</div>
                </div>
                {!s.current && <Button size="sm" variant="ghost" onClick={() => setConfirm([s])}>Revoke</Button>}
              </li>
            )
          })}
        </ul>
      )}
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={confirm?.length === 1 ? `Sign out ${confirm[0].device}?` : 'Sign out all other sessions?'}
        description="That device will need to sign in again with your password and two-factor code."
        confirmLabel="Sign out"
        destructive
        loading={busy}
        onConfirm={() => confirm && revoke(confirm)}
      />
    </SectionCard>
  )
}
