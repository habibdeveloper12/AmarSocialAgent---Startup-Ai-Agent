import { useMemo } from 'react'
import type { Contact } from '@shared/types.ts'
import { useList } from '@/data/hooks'

/** All workspace contacts plus an id → contact lookup (call logs, campaigns, softphone). */
export function useContacts() {
  const q = useList('contacts', { order: [{ column: 'name', ascending: true }] })
  const byId = useMemo(() => new Map((q.data ?? []).map((c) => [c.id, c])), [q.data])
  return { ...q, byId, nameOf: (id: string | null | undefined): string => (id ? byId.get(id)?.name : undefined) ?? 'Unknown caller', get: (id: string | null | undefined): Contact | undefined => (id ? byId.get(id) : undefined) }
}
