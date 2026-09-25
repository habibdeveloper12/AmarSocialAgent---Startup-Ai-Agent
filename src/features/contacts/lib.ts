// Contacts module helpers: constants, derived data hooks, duplicate detection and bulk writes.

import { useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { toast } from 'sonner'
import { f } from '@shared/db.ts'
import type { ChannelType } from '@shared/channels.ts'
import type { Contact, LeadStatus, Role, TableName } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useList } from '@/data/hooks'
import { ROLE_RANK } from '@shared/rls.ts'

export const LEAD_STATUSES: { value: LeadStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'customer', label: 'Customer' },
  { value: 'unqualified', label: 'Unqualified' },
  { value: 'lost', label: 'Lost' },
]

export const SOURCES = ['facebook', 'instagram', 'website', 'google', 'referral', 'whatsapp', 'meta lead form', 'import', 'manual']

export const sourceLabel = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : '—')

/** Active (not merged) contacts in the workspace. */
export function useContacts() {
  return useList('contacts', { filters: [f.is('merged_into', null)], order: [{ column: 'created_at', ascending: false }] }, { key: ['active'] })
}

/** contact_id → unique channel types from contact_identities. */
export function useChannelMap() {
  const q = useList('contact_identities')
  const map = useMemo(() => {
    const m = new Map<string, ChannelType[]>()
    for (const i of q.data ?? []) {
      const arr = m.get(i.contact_id) ?? []
      if (!arr.includes(i.channel_type)) arr.push(i.channel_type)
      m.set(i.contact_id, arr)
    }
    return m
  }, [q.data])
  return { map, isLoading: q.isLoading }
}

export function scoreTone(score: number) {
  if (score >= 70) return { label: 'Hot', cls: 'bg-primary-soft text-[#a4460b] dark:text-secondary', bar: 'bg-primary' }
  if (score >= 40) return { label: 'Warm', cls: 'bg-warning-soft text-[#7a5500] dark:text-[#f5cf6e]', bar: 'bg-warning' }
  return { label: 'Cold', cls: 'bg-accent-soft text-[#245e93] dark:text-accent', bar: 'bg-accent' }
}

export function roleHint(min: Role) {
  return `Requires the ${min[0].toUpperCase() + min.slice(1)} role or higher`
}
export const atLeast = (role: Role | null, min: Role) => !!role && ROLE_RANK[role] >= ROLE_RANK[min]

// ─── Duplicate detection ───────────────────────────────────────────────────
export type DupReason = 'email' | 'phone' | 'name'
export interface DupGroup {
  key: string
  contacts: Contact[]
  reasons: DupReason[]
}

const normPhone = (p: string | null) => (p ? p.replace(/\D/g, '').replace(/^61/, '0') : '')
const normEmail = (e: string | null) => (e ? e.trim().toLowerCase() : '')
const normName = (n: string) => n.trim().toLowerCase().replace(/\s+/g, ' ')

export function findDuplicates(contacts: Contact[]): DupGroup[] {
  const parent = new Map<string, string>()
  const find = (x: string): string => {
    const p = parent.get(x) ?? x
    if (p === x) return x
    const r = find(p)
    parent.set(x, r)
    return r
  }
  const union = (a: string, b: string) => {
    const ra = find(a), rb = find(b)
    if (ra !== rb) parent.set(rb, ra)
  }
  const pairReasons = new Map<string, Set<DupReason>>()
  const index = (reason: DupReason, keyOf: (c: Contact) => string) => {
    const seen = new Map<string, string>()
    for (const c of contacts) {
      const k = keyOf(c)
      if (!k) continue
      const first = seen.get(k)
      if (first) {
        union(first, c.id)
        const s = pairReasons.get(first) ?? new Set()
        s.add(reason)
        pairReasons.set(first, s)
        const t = pairReasons.get(c.id) ?? new Set()
        t.add(reason)
        pairReasons.set(c.id, t)
      } else seen.set(k, c.id)
    }
  }
  index('email', (c) => normEmail(c.email))
  index('phone', (c) => (normPhone(c.phone).length >= 8 ? normPhone(c.phone) : ''))
  index('name', (c) => normName(c.name))

  const groups = new Map<string, Contact[]>()
  for (const c of contacts) {
    if (!pairReasons.has(c.id)) continue
    const r = find(c.id)
    groups.set(r, [...(groups.get(r) ?? []), c])
  }
  return [...groups.entries()]
    .filter(([, cs]) => cs.length > 1)
    .map(([key, cs]) => {
      const reasons = new Set<DupReason>()
      cs.forEach((c) => pairReasons.get(c.id)?.forEach((x) => reasons.add(x)))
      // Oldest / richest record first as the suggested primary
      const sorted = [...cs].sort((a, b) => b.lead_score + b.deal_value / 100 - (a.lead_score + a.deal_value / 100) || a.created_at.localeCompare(b.created_at))
      return { key, contacts: sorted, reasons: [...reasons] }
    })
}

export const REASON_LABEL: Record<DupReason, string> = { email: 'Same email', phone: 'Same phone', name: 'Same name' }

/** Direct Db access for multi-row operations (bulk edit, import, merge) + cache invalidation. */
export function useBulk() {
  const { backend } = useWorkspace()
  const qc = useQueryClient()
  const invalidate = (tables: TableName[]) => tables.forEach((t) => qc.invalidateQueries({ queryKey: [t] }))
  async function run<T>(label: string, tables: TableName[], fn: (db: typeof backend.db) => Promise<T>, success?: string): Promise<T | undefined> {
    try {
      const r = await fn(backend.db)
      invalidate(tables)
      if (success) toast.success(success)
      return r
    } catch (e) {
      toast.error(e instanceof Error ? e.message : `${label} failed`)
      invalidate(tables)
      return undefined
    }
  }
  return { db: backend.db, run, invalidate }
}

export const CONTACT_FIELDS: { key: keyof Contact | 'skip'; label: string }[] = [
  { key: 'skip', label: 'Don’t import' },
  { key: 'name', label: 'Name' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'company', label: 'Company' },
  { key: 'city', label: 'City / suburb' },
  { key: 'lead_status', label: 'Lead status' },
  { key: 'lead_score', label: 'Lead score' },
  { key: 'deal_value', label: 'Deal value' },
  { key: 'tags', label: 'Tags (comma separated)' },
  { key: 'source', label: 'Source' },
]

export function blankContact(): Omit<Contact, 'id' | 'created_at' | 'workspace_id'> {
  return {
    name: '', email: null, phone: null, avatar_url: null, company: null, city: null, lead_status: 'new', lead_score: 10, deal_value: 0, tags: [], owner_id: null,
    source: 'manual', custom: {}, qualification: [], crm_sync: { provider: 'HubSpot', status: 'pending', synced_at: null, external_id: null },
    do_not_call: false, consent_sms: false, last_seen_at: null, merged_into: null,
  }
}
