// In-browser Db for demo mode. Holds the seeded dataset in memory, enforces the same
// membership + role rules as Postgres RLS, and emits change events like Supabase Realtime.

import { cosine } from '@shared/embedding.ts'
import type { ChangeEvent, Db, Filter, QuerySpec } from '@shared/db.ts'
import { uuid } from '@shared/db.ts'
import { ROLE_RANK, WRITE_ROLE, roleAtLeast } from '@shared/rls.ts'
import type { SeedData } from '@shared/seed.ts'
import type { Role, Row, TableName } from '@shared/types.ts'

type Store = { [K in TableName]: Row<K>[] }
type Listener = (e: ChangeEvent) => void

export class MemoryStore {
  data: Store
  users: SeedData['users']
  private listeners = new Set<Listener>()

  constructor(seed: SeedData) {
    const { users, ...tables } = seed
    this.users = users
    this.data = tables as Store
  }

  on(l: Listener) {
    this.listeners.add(l)
    return () => this.listeners.delete(l)
  }

  emit(e: ChangeEvent) {
    // Deliver asynchronously, like a network push.
    setTimeout(() => this.listeners.forEach((l) => l(e)), 0)
  }

  roleOf(userId: string, workspaceId: string): Role | null {
    return (this.data.workspace_members.find((m) => m.user_id === userId && m.workspace_id === workspaceId && m.status === 'active')?.role as Role) ?? null
  }

  /** userId null = service role (no RLS). */
  asUser(userId: string | null): Db {
    return createMemoryDb(this, userId)
  }
}

function get(row: any, col: string) {
  return row[col]
}

function matches(row: any, flt: Filter): boolean {
  switch (flt.op) {
    case 'eq': return get(row, flt.column) === flt.value
    case 'neq': return get(row, flt.column) !== flt.value
    case 'in': return flt.value.includes(get(row, flt.column))
    case 'gte': return get(row, flt.column) != null && get(row, flt.column) >= (flt.value as any)
    case 'lte': return get(row, flt.column) != null && get(row, flt.column) <= (flt.value as any)
    case 'lt': return get(row, flt.column) != null && get(row, flt.column) < (flt.value as any)
    case 'is': return flt.value === null ? get(row, flt.column) == null : get(row, flt.column) === flt.value
    case 'contains': {
      const v = get(row, flt.column)
      return Array.isArray(v) && flt.value.every((x) => v.includes(x))
    }
    case 'ilike': {
      const term = flt.value.toLowerCase().trim()
      return !term || flt.columns.some((c) => String(get(row, c) ?? '').toLowerCase().includes(term))
    }
  }
}

const clone = <T,>(v: T): T => (typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)))

function createMemoryDb(store: MemoryStore, userId: string | null): Db {
  const memberWorkspaces = () =>
    userId === null ? null : new Set(store.data.workspace_members.filter((m) => m.user_id === userId && m.status === 'active').map((m) => m.workspace_id))

  function visible(table: TableName, row: any): boolean {
    if (userId === null) return true
    const ws = memberWorkspaces()!
    if (table === 'workspaces') return ws.has(row.id)
    if (table === 'agencies') return row.owner_id === userId || store.data.workspaces.some((w) => w.agency_id === row.id && ws.has(w.id))
    if (table === 'profiles') return row.id === userId || store.data.workspace_members.some((m) => m.user_id === row.id && ws.has(m.workspace_id))
    if (!ws.has(row.workspace_id)) return false
    if (table === 'notifications') return row.user_id == null || row.user_id === userId
    if (table === 'notification_prefs' || table === 'user_sessions') return row.user_id === userId
    if (table === 'audit_logs') return roleAtLeast(store.roleOf(userId, row.workspace_id), 'admin')
    return true
  }

  function assertWrite(table: TableName, row: any) {
    if (userId === null) return
    const rule = WRITE_ROLE[table] ?? 'admin'
    if (rule === 'service') throw new Error(`Permission denied: ${table} is managed by the server`)
    if (rule === 'self') {
      if ((table === 'profiles' ? row.id : row.user_id) !== userId) throw new Error('Permission denied')
      return
    }
    const ws = table === 'workspaces' ? row.id : table === 'agencies' ? null : row.workspace_id
    if (table === 'agencies') {
      if (row.owner_id !== userId) throw new Error('Permission denied')
      return
    }
    const role = store.roleOf(userId, ws)
    if (!role || ROLE_RANK[role] < ROLE_RANK[rule]) {
      throw new Error(`Permission denied: your role (${role ?? 'none'}) cannot change ${table.replace(/_/g, ' ')}. ${rule[0].toUpperCase() + rule.slice(1)} or higher is required.`)
    }
    if (table === 'workspace_members' && row.role === 'owner' && role !== 'owner') throw new Error('Only owners can manage owners')
  }

  function query<T extends TableName>(table: T, spec: QuerySpec = {}) {
    let rows = (store.data[table] as any[]).filter((r) => visible(table, r) && (spec.filters ?? []).every((f) => matches(r, f)))
    for (const o of [...(spec.order ?? [])].reverse()) {
      const dir = o.ascending === false ? -1 : 1
      rows = [...rows].sort((a, b) => {
        const x = a[o.column], y = b[o.column]
        if (x == null && y == null) return 0
        if (x == null) return 1
        if (y == null) return -1
        return (x < y ? -1 : x > y ? 1 : 0) * dir
      })
    }
    return rows as Row<T>[]
  }

  const delay = () => new Promise((r) => setTimeout(r, 60 + Math.random() * 140))

  return {
    async list(table, spec) {
      await delay()
      const rows = query(table, spec)
      const start = spec?.offset ?? 0
      return clone(spec?.limit != null ? rows.slice(start, start + spec.limit) : rows.slice(start))
    },
    async page(table, spec) {
      await delay()
      const rows = query(table, spec)
      const start = spec.offset ?? 0
      const slice = rows.slice(start, start + spec.limit)
      return { rows: clone(slice), nextOffset: start + spec.limit < rows.length ? start + spec.limit : null, total: rows.length }
    },
    async count(table, spec) {
      return query(table, spec).length
    },
    async get(table, id) {
      const row = (store.data[table] as any[]).find((r) => r.id === id)
      return row && visible(table, row) ? clone(row) : null
    },
    async insert(table, input) {
      await delay()
      const list = Array.isArray(input) ? input : [input]
      const now = new Date().toISOString()
      const created = list.map((r: any) => ({ id: uuid(), created_at: now, ...r }))
      created.forEach((r) => assertWrite(table, r))
      ;(store.data[table] as any[]).push(...created)
      created.forEach((r) => store.emit({ type: 'INSERT', table, new: clone(r), old: null }))
      return clone(created) as any
    },
    async update(table, id, patch) {
      await delay()
      const arr = store.data[table] as any[]
      const idx = arr.findIndex((r) => r.id === id)
      if (idx < 0 || !visible(table, arr[idx])) throw new Error(`${table} row not found`)
      assertWrite(table, arr[idx])
      const old = arr[idx]
      const next = { ...old, ...patch, id: old.id, workspace_id: old.workspace_id }
      if ('updated_at' in old && !('updated_at' in patch)) next.updated_at = new Date().toISOString()
      arr[idx] = next
      store.emit({ type: 'UPDATE', table, new: clone(next), old: clone(old) })
      return clone(next)
    },
    async updateWhere(table, filters, patch) {
      const rows = query(table, { filters })
      for (const r of rows) await this.update(table, (r as any).id, patch)
      return rows.length
    },
    async remove(table, id) {
      await delay()
      const arr = store.data[table] as any[]
      const idx = arr.findIndex((r) => r.id === id)
      if (idx < 0) return
      assertWrite(table, arr[idx])
      const [old] = arr.splice(idx, 1)
      store.emit({ type: 'DELETE', table, new: null, old: clone(old) })
    },
    async matchKnowledge(agentId, embedding, k) {
      return query('knowledge_items', { filters: [{ op: 'eq', column: 'agent_id', value: agentId }, { op: 'eq', column: 'status', value: 'ready' }] })
        .filter((r) => r.embedding)
        .map((r) => ({ ...r, similarity: cosine(r.embedding!, embedding) }))
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, k)
    },
  }
}
