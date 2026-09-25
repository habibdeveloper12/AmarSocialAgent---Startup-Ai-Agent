// Db implementation over a supabase-js client. The client is passed in so this file
// has no import of its own and works in both the browser bundle and Deno.

import type { Db, Filter, QuerySpec } from './db.ts'
import type { Row, TableName } from './types.ts'

type SupabaseLike = { from: (table: string) => any; rpc: (fn: string, args: Record<string, unknown>) => any }

function applyFilters(q: any, filters: Filter[] = []) {
  for (const flt of filters) {
    switch (flt.op) {
      case 'eq': q = q.eq(flt.column, flt.value); break
      case 'neq': q = q.neq(flt.column, flt.value); break
      case 'in': q = q.in(flt.column, flt.value); break
      case 'gte': q = q.gte(flt.column, flt.value); break
      case 'lte': q = q.lte(flt.column, flt.value); break
      case 'lt': q = q.lt(flt.column, flt.value); break
      case 'is': q = q.is(flt.column, flt.value); break
      case 'contains': q = q.contains(flt.column, flt.value); break
      case 'ilike': {
        const term = flt.value.replace(/[%,()]/g, ' ').trim()
        if (term) q = q.or(flt.columns.map((c) => `${c}.ilike.%${term}%`).join(','))
        break
      }
    }
  }
  return q
}

function applySpec(q: any, spec: QuerySpec = {}) {
  q = applyFilters(q, spec.filters)
  for (const o of spec.order ?? []) q = q.order(o.column, { ascending: o.ascending ?? true })
  if (spec.limit != null) {
    const from = spec.offset ?? 0
    q = q.range(from, from + spec.limit - 1)
  }
  return q
}

function unwrap<T>(res: { data: T; error: any }): T {
  if (res.error) throw new Error(res.error.message ?? String(res.error))
  return res.data
}

export function createSupabaseDb(client: SupabaseLike): Db {
  return {
    async list<T extends TableName>(table: T, spec?: QuerySpec) {
      return unwrap(await applySpec(client.from(table).select('*'), spec)) as Row<T>[]
    },
    async page<T extends TableName>(table: T, spec: QuerySpec & { limit: number }) {
      // Fetch one extra row to know whether another page exists.
      const offset = spec.offset ?? 0
      const rows = unwrap(await applySpec(client.from(table).select('*'), { ...spec, limit: spec.limit + 1, offset })) as Row<T>[]
      const hasMore = rows.length > spec.limit
      return { rows: rows.slice(0, spec.limit), nextOffset: hasMore ? offset + spec.limit : null }
    },
    async count(table, spec) {
      const res = await applyFilters(client.from(table).select('id', { count: 'exact', head: true }), spec?.filters)
      if (res.error) throw new Error(res.error.message)
      return res.count ?? 0
    },
    async get<T extends TableName>(table: T, id: string) {
      return unwrap(await client.from(table).select('*').eq('id', id).maybeSingle()) as Row<T> | null
    },
    async insert<T extends TableName>(table: T, rows: Partial<Row<T>> | Partial<Row<T>>[]) {
      return unwrap(await client.from(table).insert(rows).select('*')) as Row<T>[]
    },
    async update<T extends TableName>(table: T, id: string, patch: Partial<Row<T>>) {
      return unwrap(await client.from(table).update(patch).eq('id', id).select('*').single()) as Row<T>
    },
    async updateWhere(table, filters, patch) {
      const data = unwrap(await applyFilters(client.from(table).update(patch), filters).select('id')) as unknown[]
      return data.length
    },
    async remove(table, id) {
      unwrap(await client.from(table).delete().eq('id', id))
    },
    async matchKnowledge(agentId, embedding, k) {
      return unwrap(await client.rpc('match_knowledge', { p_agent_id: agentId, p_embedding: embedding, p_k: k })) as any
    },
  }
}
