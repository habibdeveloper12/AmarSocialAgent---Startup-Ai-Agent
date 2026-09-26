// Platform super-admin API: cross-workspace overview. Only users listed in public.platform_admins.
import { cors, json, service } from '../_shared/serve.ts'
import { reportError } from '../_shared/monitoring.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: auth } = await service.auth.getUser(token)
    if (!auth?.user) return json({ error: 'Not signed in' }, 401)
    const { data: admin } = await service.from('platform_admins').select('user_id').eq('user_id', auth.user.id).maybeSingle()
    if (!admin) return json({ error: 'Platform admins only' }, 403)

    const today = new Date().toISOString().slice(0, 10)
    const [workspaces, members, subs, usage, profiles, users] = await Promise.all([
      service.from('workspaces').select('id, name, industry, created_at, agency_id').order('created_at', { ascending: false }),
      service.from('workspace_members').select('workspace_id, user_id, role'),
      service.from('subscriptions').select('workspace_id, plan, status, current_period_end'),
      service.from('ai_usage_daily').select('workspace_id, calls').eq('day', today),
      service.from('profiles').select('id, full_name, email'),
      service.auth.admin.listUsers({ perPage: 1000 }),
    ])
    for (const r of [workspaces, members, subs, usage, profiles]) if (r.error) throw r.error

    const profileById = new Map((profiles.data ?? []).map((p) => [p.id, p]))
    const rows = (workspaces.data ?? []).map((w) => {
      const m = (members.data ?? []).filter((x) => x.workspace_id === w.id)
      const owner = profileById.get(m.find((x) => x.role === 'owner')?.user_id ?? '')
      const sub = (subs.data ?? []).find((s) => s.workspace_id === w.id)
      return {
        id: w.id, name: w.name, industry: w.industry, created_at: w.created_at,
        owner_name: owner?.full_name ?? null, owner_email: owner?.email ?? null,
        members: m.length, plan: sub?.plan ?? null, status: sub?.status ?? null, period_end: sub?.current_period_end ?? null,
        ai_calls_today: (usage.data ?? []).find((u) => u.workspace_id === w.id)?.calls ?? 0,
      }
    })
    const memberCount = new Map<string, number>()
    for (const m of members.data ?? []) memberCount.set(m.user_id, (memberCount.get(m.user_id) ?? 0) + 1)
    const userRows = (users.data?.users ?? []).map((u) => ({
      id: u.id, email: u.email, name: profileById.get(u.id)?.full_name ?? null, created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at ?? null, confirmed: !!u.email_confirmed_at, workspaces: memberCount.get(u.id) ?? 0,
    })).sort((a, b) => b.created_at.localeCompare(a.created_at))

    const weekAgo = Date.now() - 7 * 864e5
    return json({
      stats: {
        workspaces: rows.length,
        users: userRows.length,
        signups_7d: userRows.filter((u) => new Date(u.created_at).getTime() > weekAgo).length,
        trialing: rows.filter((r) => r.status === 'trialing').length,
        ai_calls_today: rows.reduce((s, r) => s + r.ai_calls_today, 0),
      },
      workspaces: rows,
      users: userRows,
    })
  } catch (e) {
    console.error('platform-admin', e)
    reportError('platform-admin', e)
    return json({ error: e instanceof Error ? e.message : String(e) }, 400)
  }
})
