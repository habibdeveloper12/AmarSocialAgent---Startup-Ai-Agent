// TanStack Query hooks over the backend Db. Query keys always start with the table name
// ([table, workspaceId, ...]) so realtime events can invalidate by table.

import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query'
import { useEffect } from 'react'
import { toast } from 'sonner'
import { f, type QuerySpec } from '@shared/db.ts'
import { GLOBAL_TABLES, type Row, type TableName } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'

function scoped(table: TableName, workspaceId: string, spec: QuerySpec = {}): QuerySpec {
  if (GLOBAL_TABLES.includes(table)) return spec
  return { ...spec, filters: [f.eq('workspace_id', workspaceId), ...(spec.filters ?? [])] }
}

/** List rows of a table in the current workspace. */
export function useList<T extends TableName>(table: T, spec?: QuerySpec, opts?: Partial<UseQueryOptions<Row<T>[]>> & { key?: unknown[] }) {
  const { backend, workspaceId } = useWorkspace()
  return useQuery<Row<T>[]>({
    queryKey: [table, workspaceId, ...(opts?.key ?? [JSON.stringify(spec ?? {})])],
    queryFn: () => backend.db.list(table, scoped(table, workspaceId, spec)),
    ...opts,
  })
}

export function useRow<T extends TableName>(table: T, id: string | null | undefined, opts?: Partial<UseQueryOptions<Row<T> | null>>) {
  const { backend, workspaceId } = useWorkspace()
  return useQuery<Row<T> | null>({
    queryKey: [table, workspaceId, 'row', id],
    enabled: !!id,
    queryFn: () => backend.db.get(table, id!),
    ...opts,
  })
}

/** Offset-paginated infinite list (inbox, message history, comments). */
export function useInfiniteList<T extends TableName>(table: T, spec: QuerySpec, pageSize = 30, key?: unknown[]) {
  const { backend, workspaceId } = useWorkspace()
  return useInfiniteQuery({
    queryKey: [table, workspaceId, 'infinite', ...(key ?? [JSON.stringify(spec)])],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => backend.db.page(table, { ...scoped(table, workspaceId, spec), limit: pageSize, offset: pageParam }),
    getNextPageParam: (last) => last.nextOffset,
  })
}

function errorToast(e: unknown) {
  toast.error(e instanceof Error ? e.message : 'Something went wrong')
}

export function useInsert<T extends TableName>(table: T, opts?: { success?: string; invalidate?: TableName[] }) {
  const { backend, workspaceId } = useWorkspace()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (rows: Partial<Row<T>> | Partial<Row<T>>[]) => {
      const add = (r: Partial<Row<T>>) => (GLOBAL_TABLES.includes(table) ? r : { workspace_id: workspaceId, ...r })
      return backend.db.insert(table, Array.isArray(rows) ? rows.map(add) : add(rows))
    },
    onSuccess: () => {
      ;[table, ...(opts?.invalidate ?? [])].forEach((t) => qc.invalidateQueries({ queryKey: [t] }))
      if (opts?.success) toast.success(opts.success)
    },
    onError: errorToast,
  })
}

export function useUpdate<T extends TableName>(table: T, opts?: { success?: string; invalidate?: TableName[] }) {
  const { backend } = useWorkspace()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<Row<T>> }) => backend.db.update(table, id, patch),
    onSuccess: () => {
      ;[table, ...(opts?.invalidate ?? [])].forEach((t) => qc.invalidateQueries({ queryKey: [t] }))
      if (opts?.success) toast.success(opts.success)
    },
    onError: errorToast,
  })
}

export function useRemove<T extends TableName>(table: T, opts?: { success?: string; invalidate?: TableName[] }) {
  const { backend } = useWorkspace()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => backend.db.remove(table, id),
    onSuccess: () => {
      ;[table, ...(opts?.invalidate ?? [])].forEach((t) => qc.invalidateQueries({ queryKey: [t] }))
      if (opts?.success) toast.success(opts.success)
    },
    onError: errorToast,
  })
}

/**
 * Calls a server function (Edge Function in supabase mode, in-browser handler in demo mode).
 * workspaceId is added automatically. Invalidates the given tables on success.
 */
export function useInvoke<TRes = any, TBody extends Record<string, unknown> = Record<string, unknown>>(
  fn: string,
  opts?: { success?: string | ((r: TRes) => string); invalidate?: TableName[]; silentError?: boolean },
) {
  const { backend, workspaceId } = useWorkspace()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: TBody) => backend.invoke<TRes>(fn, { workspaceId, ...body }),
    onSuccess: (res) => {
      opts?.invalidate?.forEach((t) => qc.invalidateQueries({ queryKey: [t] }))
      if (opts?.success) toast.success(typeof opts.success === 'function' ? opts.success(res) : opts.success)
    },
    onError: opts?.silentError ? undefined : errorToast,
  })
}

/** Live updates: invalidate cached queries for these tables whenever a row changes. */
export function useRealtimeInvalidate(tables: TableName[], onEvent?: (table: TableName, row: any, type: string) => void) {
  const { backend, workspaceId } = useWorkspace()
  const qc = useQueryClient()
  useEffect(() => {
    const timers = new Map<string, ReturnType<typeof setTimeout>>()
    const unsubs = tables.map((t) =>
      backend.subscribe(t, workspaceId, (e) => {
        // Debounce bursts (one simulate call can write many rows).
        clearTimeout(timers.get(t))
        timers.set(t, setTimeout(() => qc.invalidateQueries({ queryKey: [t] }), 120))
        onEvent?.(t, e.new ?? e.old, e.type)
      }),
    )
    return () => {
      unsubs.forEach((u) => u())
      timers.forEach((x) => clearTimeout(x))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend, workspaceId, qc, tables.join(',')])
}

/** Map of user id → display name/profile for the current workspace. */
export function useMemberLookup() {
  const { members } = useWorkspace()
  return (id: string | null | undefined) => members.find((m) => m.user_id === id)?.profile
}
