// Single entry point for data, auth, server functions and realtime.
// VITE_DATA_MODE=supabase → local/hosted Supabase (RLS, Edge Functions, Realtime)
// VITE_DATA_MODE=demo     → in-browser seeded store running the same handler code

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { createMockAdapters } from '@shared/adapters/mock.ts'
import type { ChangeEvent, Db } from '@shared/db.ts'
import { HANDLERS } from '@shared/handlers/index.ts'
import { createSupabaseDb } from '@shared/supabaseDb.ts'
import type { TableName } from '@shared/types.ts'
import { MemoryStore } from './memoryDb'

export type DataMode = 'supabase' | 'demo'

export interface SessionUser {
  id: string
  email: string
}

export interface Backend {
  mode: DataMode
  db: Db
  auth: {
    getUser(): Promise<SessionUser | null>
    signIn(email: string, password: string): Promise<SessionUser>
    signUp(email: string, password: string, fullName: string): Promise<SessionUser | null>
    signOut(): Promise<void>
    resetPassword(email: string): Promise<void>
    /** Sets a new password for the signed-in user (after following a reset link). */
    updatePassword(password: string): Promise<void>
    isPlatformAdmin(): Promise<boolean>
    onChange(cb: (user: SessionUser | null) => void): () => void
  }
  invoke<T = unknown>(fn: string, body: Record<string, unknown>): Promise<T>
  /** Stores a file in the workspace's media folder and returns a public https URL (platforms fetch media from it). */
  uploadFile(workspaceId: string, file: Blob, name: string): Promise<string>
  subscribe(table: TableName, workspaceId: string, cb: (e: ChangeEvent) => void): () => void
}

const env = import.meta.env
export const DATA_MODE: DataMode = (env.VITE_DATA_MODE as DataMode) === 'supabase' ? 'supabase' : 'demo'
/** Simulate buttons and the demo-login panel. Always on in demo mode; off against a real backend unless VITE_DEMO_TOOLS=true. */
export const DEMO_TOOLS = DATA_MODE === 'demo' || env.VITE_DEMO_TOOLS === 'true'
/** One-click demo role logins on the login page (testing). Turn off before launch: VITE_DEMO_LOGINS=false. */
export const DEMO_LOGINS = DEMO_TOOLS || env.VITE_DEMO_LOGINS === 'true'
/** Demo super-admin button: only in local dev builds, and only when its password is set in .env.local. */
export const DEMO_SUPERADMIN = env.DEV && env.VITE_DEMO_SUPERADMIN_EMAIL && env.VITE_DEMO_SUPERADMIN_PASSWORD
  ? { email: env.VITE_DEMO_SUPERADMIN_EMAIL as string, password: env.VITE_DEMO_SUPERADMIN_PASSWORD as string }
  : null

// ─── Supabase ──────────────────────────────────────────────────────────────
function supabaseBackend(): Backend {
  const client: SupabaseClient = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY)
  const toUser = (u: { id: string; email?: string } | null | undefined): SessionUser | null => (u ? { id: u.id, email: u.email ?? '' } : null)
  return {
    mode: 'supabase',
    db: createSupabaseDb(client),
    auth: {
      async getUser() {
        const { data } = await client.auth.getSession()
        return toUser(data.session?.user)
      },
      async signIn(email, password) {
        const { data, error } = await client.auth.signInWithPassword({ email, password })
        if (error) throw new Error(error.message)
        return toUser(data.user)!
      },
      async signUp(email, password, fullName) {
        const { data, error } = await client.auth.signUp({ email, password, options: { data: { full_name: fullName }, emailRedirectTo: `${location.origin}/onboarding` } })
        if (error) throw new Error(error.message)
        // With email confirmation on there is no session yet: the user must click the emailed link first.
        return data.session ? toUser(data.user) : null
      },
      async signOut() {
        await client.auth.signOut()
      },
      async resetPassword(email) {
        const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` })
        if (error) throw new Error(error.message)
      },
      async updatePassword(password) {
        const { error } = await client.auth.updateUser({ password })
        if (error) throw new Error(error.message)
      },
      async isPlatformAdmin() {
        const { data } = await client.rpc('is_platform_admin')
        return data === true
      },
      onChange(cb) {
        const { data } = client.auth.onAuthStateChange((_e, session) => cb(toUser(session?.user)))
        return () => data.subscription.unsubscribe()
      },
    },
    async invoke(fn, body) {
      const { data, error } = await client.functions.invoke(fn, { body })
      if (error) {
        const ctx = (error as any).context
        const detail = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null
        throw new Error(detail?.error ?? error.message)
      }
      if (data?.error) throw new Error(data.error)
      return data
    },
    async uploadFile(workspaceId, file, name) {
      if (file.size > 25e6) throw new Error(`${name} is larger than 25 MB — Facebook and Instagram won’t accept it.`)
      const safe = name.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '').slice(-80) || 'file'
      const path = `${workspaceId}/${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}-${safe}`
      const { error } = await client.storage.from('media').upload(path, file, { contentType: file.type || undefined, cacheControl: '31536000', upsert: false })
      if (error) throw new Error(`Upload failed: ${error.message}`)
      return client.storage.from('media').getPublicUrl(path).data.publicUrl
    },
    subscribe(table, workspaceId, cb) {
      const ch = client
        .channel(`rt-${table}-${workspaceId}-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes' as any, { event: '*', schema: 'public', table, filter: `workspace_id=eq.${workspaceId}` }, (p: any) =>
          cb({ type: p.eventType, table, new: p.new && Object.keys(p.new).length ? p.new : null, old: p.old ?? null }),
        )
        .subscribe()
      return () => void client.removeChannel(ch)
    },
  }
}

// ─── Demo (in-browser) ─────────────────────────────────────────────────────
const SESSION_KEY = 'asc-demo-session'

async function demoBackend(): Promise<Backend> {
  const { generateSeed } = await import('@shared/seed.ts')
  const store = new MemoryStore(generateSeed())
  const adapters = createMockAdapters()
  let current: SessionUser | null = null
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (raw) current = JSON.parse(raw)
  } catch {
    /* storage unavailable */
  }
  const listeners = new Set<(u: SessionUser | null) => void>()
  const setUser = (u: SessionUser | null) => {
    current = u
    try {
      if (u) localStorage.setItem(SESSION_KEY, JSON.stringify(u))
      else localStorage.removeItem(SESSION_KEY)
    } catch {
      /* ignore */
    }
    listeners.forEach((l) => l(u))
  }

  // The db proxy always acts as the signed-in user, so demo mode enforces RLS-equivalent rules.
  const db = new Proxy({} as Db, {
    get: (_t, prop: keyof Db) => {
      const scoped = store.asUser(current?.id ?? '__anon__') as any
      return scoped[prop].bind(scoped)
    },
  })

  // Handlers that the server runs with the service role (after a role check) get the unscoped store here too.
  const SERVICE_HANDLERS = new Set(['simulate', 'post-scheduler', 'ads-sync', 'oauth-connect', 'workspace-create', 'team', 'onboard'])

  // Demo stand-in for Supabase auth.admin.inviteUserByEmail: an account + profile, no email is sent.
  async function inviteUser(email: string, fullName: string) {
    const existing = store.users.find((u) => u.email.toLowerCase() === email)
    if (existing) return existing.id
    const id = crypto.randomUUID()
    store.users.push({ id, email, password: crypto.randomUUID(), full_name: fullName })
    await store.asUser(null).insert('profiles', { id, email, full_name: fullName, avatar_url: null, title: null, two_factor_enabled: false })
    return id
  }
  const MIN_ROLE: Record<string, 'agent' | 'manager' | 'admin' | 'owner'> = {
    simulate: 'agent', 'post-scheduler': 'manager', 'ads-sync': 'manager', 'oauth-connect': 'admin', billing: 'owner', 'workspace-create': 'owner',
    'ai-reply': 'agent', 'ai-write': 'agent', 'send-message': 'agent', 'comment-action': 'agent', 'publish-post': 'agent', 'ads-action': 'manager',
    'ads-create': 'manager', 'ads-connect': 'admin', voice: 'agent', knowledge: 'manager',
  }

  return {
    mode: 'demo',
    db,
    auth: {
      async getUser() {
        return current
      },
      async signIn(email, password) {
        await new Promise((r) => setTimeout(r, 450))
        const u = store.users.find((x) => x.email.toLowerCase() === email.toLowerCase().trim())
        if (!u || u.password !== password) throw new Error('Invalid login credentials')
        const user = { id: u.id, email: u.email }
        setUser(user)
        return user
      },
      async signUp() {
        throw new Error('Sign-up is disabled in demo mode. Use one of the demo accounts, or run with VITE_DATA_MODE=supabase.')
      },
      async signOut() {
        setUser(null)
      },
      async resetPassword() {
        await new Promise((r) => setTimeout(r, 400))
      },
      async updatePassword() {
        throw new Error('Passwords cannot be changed in demo mode.')
      },
      async isPlatformAdmin() {
        return false
      },
      onChange(cb) {
        listeners.add(cb)
        return () => listeners.delete(cb)
      },
    },
    // Demo mode keeps files in the browser (data URL), since nothing leaves the device.
    async uploadFile(_workspaceId, file) {
      return await new Promise<string>((resolve, reject) => {
        const r = new FileReader()
        r.onload = () => resolve(String(r.result))
        r.onerror = () => reject(r.error)
        r.readAsDataURL(file)
      })
    },
    async invoke(fn, body) {
      const handler = HANDLERS[fn]
      if (!handler) throw new Error(`Unknown function ${fn}`)
      if (!current) throw new Error('Not signed in')
      const ws = body.workspaceId as string | undefined
      const min = MIN_ROLE[fn]
      if (ws && min) {
        const role = store.roleOf(current.id, ws)
        const rank = { viewer: 1, agent: 2, manager: 3, admin: 4, owner: 5 }
        if (!role || rank[role] < rank[min]) throw new Error(`This action needs the ${min} role or higher`)
      }
      const ctx = {
        db: SERVICE_HANDLERS.has(fn) ? store.asUser(null) : store.asUser(current.id),
        adapters,
        now: () => new Date(),
        getChannelToken: async () => 'demo-token',
        inviteUser,
      }
      return (await handler(ctx, body, { userId: current.id })) as any
    },
    subscribe(table, workspaceId, cb) {
      return store.on((e) => {
        const row: any = e.new ?? e.old
        if (e.table === table && row?.workspace_id === workspaceId) cb(e)
      })
    },
  }
}

let backendPromise: Promise<Backend> | null = null
export function getBackend(): Promise<Backend> {
  backendPromise ??= DATA_MODE === 'supabase' ? Promise.resolve(supabaseBackend()) : demoBackend()
  return backendPromise
}
