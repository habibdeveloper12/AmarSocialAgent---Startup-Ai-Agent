// Backend-agnostic data access. Implemented by:
//  - supabaseDb.ts (supabase-js; used by the web app with RLS and by Edge Functions with the service role)
//  - src/data/demo/memoryDb.ts (in-browser seeded store for demo mode)

import type { Row, TableName } from './types.ts'

export type Filter =
  | { op: 'eq'; column: string; value: unknown }
  | { op: 'neq'; column: string; value: unknown }
  | { op: 'in'; column: string; value: unknown[] }
  | { op: 'gte'; column: string; value: unknown }
  | { op: 'lte'; column: string; value: unknown }
  | { op: 'lt'; column: string; value: unknown }
  | { op: 'is'; column: string; value: null | boolean }
  | { op: 'contains'; column: string; value: unknown[] }
  | { op: 'ilike'; columns: string[]; value: string }

export interface QuerySpec {
  filters?: Filter[]
  order?: { column: string; ascending?: boolean }[]
  limit?: number
  offset?: number
}

export interface PageResult<T> {
  rows: T[]
  nextOffset: number | null
  total?: number
}

export interface ChangeEvent<T = any> {
  type: 'INSERT' | 'UPDATE' | 'DELETE'
  table: TableName
  new: T | null
  old: Partial<T> | null
}

export interface Db {
  list<T extends TableName>(table: T, spec?: QuerySpec): Promise<Row<T>[]>
  page<T extends TableName>(table: T, spec: QuerySpec & { limit: number }): Promise<PageResult<Row<T>>>
  count<T extends TableName>(table: T, spec?: QuerySpec): Promise<number>
  get<T extends TableName>(table: T, id: string): Promise<Row<T> | null>
  insert<T extends TableName>(table: T, rows: Partial<Row<T>> | Partial<Row<T>>[]): Promise<Row<T>[]>
  update<T extends TableName>(table: T, id: string, patch: Partial<Row<T>>): Promise<Row<T>>
  updateWhere<T extends TableName>(table: T, filters: Filter[], patch: Partial<Row<T>>): Promise<number>
  remove<T extends TableName>(table: T, id: string): Promise<void>
  /** Vector similarity search over knowledge_items. */
  matchKnowledge(agentId: string, embedding: number[], k: number): Promise<(Row<'knowledge_items'> & { similarity: number })[]>
}

/** Small helpers so call sites stay readable. */
export const f = {
  eq: (column: string, value: unknown): Filter => ({ op: 'eq', column, value }),
  neq: (column: string, value: unknown): Filter => ({ op: 'neq', column, value }),
  in: (column: string, value: unknown[]): Filter => ({ op: 'in', column, value }),
  gte: (column: string, value: unknown): Filter => ({ op: 'gte', column, value }),
  lte: (column: string, value: unknown): Filter => ({ op: 'lte', column, value }),
  lt: (column: string, value: unknown): Filter => ({ op: 'lt', column, value }),
  is: (column: string, value: null | boolean): Filter => ({ op: 'is', column, value }),
  contains: (column: string, value: unknown[]): Filter => ({ op: 'contains', column, value }),
  search: (columns: string[], value: string): Filter => ({ op: 'ilike', columns, value }),
}

export function uuid(): string {
  const c = (globalThis as any).crypto
  if (c?.randomUUID) return c.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

export const nowIso = () => new Date().toISOString()
