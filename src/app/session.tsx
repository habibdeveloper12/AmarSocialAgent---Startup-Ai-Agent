// Auth + workspace session. Provides the backend, signed-in user, profile, workspaces (agency mode),
// the current workspace and the user's role in it.

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { f } from '@shared/db.ts'
import type { Agency, Profile, Role, Workspace, WorkspaceMember } from '@shared/types.ts'
import { getBackend, type Backend, type SessionUser } from '@/data/backend'
import { setMonitoringUser } from '@/lib/monitoring'
import { can, type Permission } from '@/lib/permissions'

const WS_KEY = 'asc-workspace'

interface SessionCtx {
  backend: Backend
  user: SessionUser | null
  profile: Profile | null
  workspaces: Workspace[]
  workspace: Workspace | null
  agency: Agency | null
  role: Role | null
  members: (WorkspaceMember & { profile: Profile | undefined })[]
  switchWorkspace: (id: string) => void
  signOut: () => Promise<void>
  can: (p: Permission) => boolean
  loadingWorkspace: boolean
  /** Platform super-admin (sees every workspace at /admin). */
  isPlatformAdmin: boolean
}

const Ctx = createContext<SessionCtx | null>(null)

export function BackendGate({ children, fallback }: { children: (b: Backend) => ReactNode; fallback: ReactNode }) {
  const [backend, setBackend] = useState<Backend | null>(null)
  useEffect(() => {
    getBackend().then(setBackend)
  }, [])
  return <>{backend ? children(backend) : fallback}</>
}

export function SessionProvider({ backend, children }: { backend: Backend; children: ReactNode }) {
  const qc = useQueryClient()
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined)
  const [wsId, setWsId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(WS_KEY)
    } catch {
      return null
    }
  })

  useEffect(() => {
    let currentId: string | null | undefined
    backend.auth.getUser().then((u) => {
      currentId = u?.id ?? null
      setUser(u)
    })
    // Supabase re-emits auth events on every token refresh and whenever the tab regains focus.
    // Only a real change of user (log in / log out / switch account) should reset the app's data.
    return backend.auth.onChange((u) => {
      const id = u?.id ?? null
      if (id === currentId) return
      currentId = id
      setUser(u)
      qc.clear()
    })
  }, [backend, qc])

  const { db } = backend
  const workspacesQ = useQuery({
    queryKey: ['workspaces', user?.id],
    enabled: !!user,
    queryFn: () => db.list('workspaces', { order: [{ column: 'created_at' }] }),
  })
  const profileQ = useQuery({ queryKey: ['profile', user?.id], enabled: !!user, queryFn: () => db.get('profiles', user!.id) })

  const workspaces = useMemo(() => workspacesQ.data ?? [], [workspacesQ.data])
  const workspace = workspaces.find((w) => w.id === wsId) ?? workspaces[0] ?? null

  const membersQ = useQuery({
    queryKey: ['workspace_members', workspace?.id],
    enabled: !!workspace,
    queryFn: async () => {
      const members = await db.list('workspace_members', { filters: [f.eq('workspace_id', workspace!.id)] })
      const profiles = await db.list('profiles', { filters: [f.in('id', members.map((m) => m.user_id))] })
      return members.map((m) => ({ ...m, profile: profiles.find((p) => p.id === m.user_id) }))
    },
  })
  const agencyQ = useQuery({
    queryKey: ['agencies', workspace?.agency_id],
    enabled: !!workspace?.agency_id,
    queryFn: () => db.get('agencies', workspace!.agency_id!),
  })

  const role = (membersQ.data?.find((m) => m.user_id === user?.id)?.role as Role | undefined) ?? null
  useEffect(() => setMonitoringUser(user?.id ?? null, workspace?.id), [user?.id, workspace?.id])
  const adminQ = useQuery({ queryKey: ['platform_admin', user?.id], enabled: !!user, staleTime: Infinity, queryFn: () => backend.auth.isPlatformAdmin() })

  const switchWorkspace = useCallback(
    (id: string) => {
      setWsId(id)
      try {
        localStorage.setItem(WS_KEY, id)
      } catch {
        /* ignore */
      }
    },
    [],
  )

  const value: SessionCtx = {
    backend,
    user: user ?? null,
    profile: profileQ.data ?? null,
    workspaces,
    workspace,
    agency: agencyQ.data ?? null,
    role,
    members: membersQ.data ?? [],
    switchWorkspace,
    signOut: () => backend.auth.signOut(),
    can: (p) => can(role, p),
    loadingWorkspace: !!user && (workspacesQ.isLoading || membersQ.isLoading),
    isPlatformAdmin: adminQ.data === true,
  }

  if (user === undefined) return null
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSession() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useSession outside SessionProvider')
  return c
}

/** Current workspace (non-null inside the authenticated app shell). */
export function useWorkspace() {
  const s = useSession()
  if (!s.workspace) throw new Error('No workspace selected')
  return { ...s, workspace: s.workspace, workspaceId: s.workspace.id }
}
