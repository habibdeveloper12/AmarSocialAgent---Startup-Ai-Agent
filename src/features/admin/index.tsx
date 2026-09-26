// Platform super-admin: every workspace and user across the platform. Access is enforced server-side
// by the platform-admin Edge Function (public.platform_admins); this page only renders what it returns.
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Bot, Building2, LogOut, RefreshCw, ShieldCheck, Sparkles, UserPlus, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Logo } from '@/app/shell/Sidebar'
import { useSession } from '@/app/session'
import { EmptyState, ErrorState, KpiCard, ListSkeleton, PageHeader } from '@/components/common'
import { Button } from '@/components/ui/button'
import { UnderlineTabs } from '@/components/ui/form-controls'
import { Badge, Card, Input } from '@/components/ui/primitives'
import { fmt } from '@/lib/utils'

interface Overview {
  stats: { workspaces: number; users: number; signups_7d: number; trialing: number; ai_calls_today: number }
  workspaces: { id: string; name: string; industry: string; created_at: string; owner_name: string | null; owner_email: string | null; members: number; plan: string | null; status: string | null; period_end: string | null; ai_calls_today: number }[]
  users: { id: string; email: string; name: string | null; created_at: string; last_sign_in_at: string | null; confirmed: boolean; workspaces: number }[]
}

const STATUS_VARIANT: Record<string, 'success' | 'info' | 'warning' | 'danger'> = { active: 'success', trialing: 'info', past_due: 'warning', cancelled: 'danger' }

export default function PlatformAdmin() {
  const { user, backend, isPlatformAdmin, workspaces, signOut } = useSession()
  const navigate = useNavigate()
  const [tab, setTab] = useState('workspaces')
  const [term, setTerm] = useState('')
  const q = useQuery({
    queryKey: ['platform-admin'],
    enabled: !!user && isPlatformAdmin,
    queryFn: () => backend.invoke<Overview>('platform-admin', {}),
  })

  const t = term.trim().toLowerCase()
  const ws = useMemo(() => (q.data?.workspaces ?? []).filter((w) => !t || `${w.name} ${w.owner_email ?? ''} ${w.industry}`.toLowerCase().includes(t)), [q.data, t])
  const users = useMemo(() => (q.data?.users ?? []).filter((u) => !t || `${u.email} ${u.name ?? ''}`.toLowerCase().includes(t)), [q.data, t])

  if (!user) return <Navigate to="/login" state={{ from: '/admin' }} replace />

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
          <Logo />
          <Badge variant="primary" className="hidden sm:inline-flex"><ShieldCheck className="size-3.5" />Platform admin</Badge>
          <div className="ml-auto flex items-center gap-2">
            {workspaces.length > 0 && <Button variant="ghost" size="sm" onClick={() => navigate('/')}><ArrowLeft />Back to app</Button>}
            <Button variant="outline" size="sm" onClick={() => signOut().then(() => navigate('/login'))}><LogOut />Log out</Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {!isPlatformAdmin ? (
          <Card><EmptyState icon={ShieldCheck} title="Platform admins only" description="This area is for the AmarSocialChat team. Your account doesn’t have platform admin access." action={<Button asChild><Link to="/">Go to your workspace</Link></Button>} /></Card>
        ) : (
          <>
            <PageHeader
              title="Platform overview"
              description="Every business and user on AmarSocialChat. Read-only — manage accounts in the Supabase dashboard."
              actions={<Button variant="outline" onClick={() => q.refetch()} loading={q.isFetching}><RefreshCw />Refresh</Button>}
            />
            <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
              <KpiCard label="Businesses" value={fmt.number(q.data?.stats.workspaces ?? 0)} icon={Building2} loading={q.isLoading} />
              <KpiCard label="Users" value={fmt.number(q.data?.stats.users ?? 0)} icon={Users} loading={q.isLoading} />
              <KpiCard label="Sign-ups (7 days)" value={fmt.number(q.data?.stats.signups_7d ?? 0)} icon={UserPlus} loading={q.isLoading} />
              <KpiCard label="On free trial" value={fmt.number(q.data?.stats.trialing ?? 0)} icon={Sparkles} loading={q.isLoading} />
              <KpiCard label="AI requests today" value={fmt.number(q.data?.stats.ai_calls_today ?? 0)} icon={Bot} loading={q.isLoading} />
            </div>

            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <UnderlineTabs tabs={[{ value: 'workspaces', label: `Businesses (${q.data?.workspaces.length ?? 0})` }, { value: 'users', label: `Users (${q.data?.users.length ?? 0})` }]} value={tab} onChange={setTab} />
              <Input aria-label="Search" placeholder={tab === 'users' ? 'Search name or email' : 'Search business or owner'} value={term} onChange={(e) => setTerm(e.target.value)} className="sm:w-72" />
            </div>

            {q.isError ? (
              <ErrorState error={q.error} onRetry={() => q.refetch()} />
            ) : q.isLoading ? (
              <Card className="p-4"><ListSkeleton rows={6} /></Card>
            ) : tab === 'workspaces' ? (
              !ws.length ? <Card><EmptyState icon={Building2} title={t ? 'No matching businesses' : 'No businesses yet'} description={t ? 'Try a different search.' : 'Businesses appear here as soon as someone signs up and completes set-up.'} action={t ? <Button variant="outline" onClick={() => setTerm('')}>Clear search</Button> : undefined} /></Card> : (
                <Card className="overflow-x-auto">
                  <table className="w-full min-w-[820px] text-left text-sm">
                    <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>{['Business', 'Owner', 'Members', 'Plan', 'Trial / period ends', 'AI today', 'Created'].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
                    </thead>
                    <tbody>
                      {ws.map((w) => (
                        <tr key={w.id} className="border-b border-border/60 last:border-0 hover:bg-muted/40">
                          <td className="px-4 py-3"><div className="font-medium">{w.name}</div><div className="text-xs text-muted-foreground">{w.industry}</div></td>
                          <td className="px-4 py-3"><div>{w.owner_name ?? '—'}</div><div className="text-xs text-muted-foreground">{w.owner_email ?? ''}</div></td>
                          <td className="px-4 py-3">{w.members}</td>
                          <td className="px-4 py-3"><span className="flex flex-wrap items-center gap-1.5"><span className="capitalize">{w.plan ?? '—'}</span>{w.status && <Badge variant={STATUS_VARIANT[w.status] ?? 'muted'} className="capitalize">{w.status.replace('_', ' ')}</Badge>}</span></td>
                          <td className="px-4 py-3">{w.period_end ? fmt.date(w.period_end) : '—'}</td>
                          <td className="px-4 py-3">{fmt.number(w.ai_calls_today)}</td>
                          <td className="px-4 py-3 text-muted-foreground">{fmt.date(w.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              )
            ) : !users.length ? (
              <Card><EmptyState icon={Users} title={t ? 'No matching users' : 'No users yet'} description={t ? 'Try a different search.' : 'People appear here when they sign up.'} action={t ? <Button variant="outline" onClick={() => setTerm('')}>Clear search</Button> : undefined} /></Card>
            ) : (
              <Card className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>{['User', 'Email confirmed', 'Businesses', 'Last log-in', 'Signed up'].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id} className="border-b border-border/60 last:border-0 hover:bg-muted/40">
                        <td className="px-4 py-3"><div className="font-medium">{u.name ?? '—'}</div><div className="text-xs text-muted-foreground">{u.email}</div></td>
                        <td className="px-4 py-3">{u.confirmed ? <Badge variant="success">Confirmed</Badge> : <Badge variant="warning">Pending</Badge>}</td>
                        <td className="px-4 py-3">{u.workspaces}</td>
                        <td className="px-4 py-3">{u.last_sign_in_at ? fmt.relative(u.last_sign_in_at) : 'Never'}</td>
                        <td className="px-4 py-3 text-muted-foreground">{fmt.date(u.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}
          </>
        )}
      </main>
    </div>
  )
}
