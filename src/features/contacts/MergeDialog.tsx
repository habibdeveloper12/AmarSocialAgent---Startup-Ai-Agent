import { motion } from 'framer-motion'
import { Crown, GitMerge } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { f } from '@shared/db.ts'
import type { Contact, TableName } from '@shared/types.ts'
import { StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { useMemberLookup } from '@/data/hooks'
import { cn, fmt } from '@/lib/utils'
import { sourceLabel, useBulk } from './lib'

type MergeField = 'name' | 'email' | 'phone' | 'company' | 'city' | 'lead_status' | 'lead_score' | 'deal_value' | 'owner_id' | 'source'
const FIELDS: { key: MergeField; label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'company', label: 'Company' },
  { key: 'city', label: 'City' },
  { key: 'lead_status', label: 'Lead status' },
  { key: 'lead_score', label: 'Lead score' },
  { key: 'deal_value', label: 'Deal value' },
  { key: 'owner_id', label: 'Owner' },
  { key: 'source', label: 'Source' },
]

/** Tables whose rows point at a contact and move to the primary on merge. */
const LINKED: TableName[] = ['contact_identities', 'conversations', 'calls', 'deals', 'notes', 'tasks', 'comments', 'lead_submissions']

export function MergeDialog({ contacts, open, onOpenChange, onMerged }: { contacts: Contact[]; open: boolean; onOpenChange: (o: boolean) => void; onMerged?: (primaryId: string) => void }) {
  const lookup = useMemberLookup()
  const { run } = useBulk()
  const [primaryId, setPrimaryId] = useState(contacts[0]?.id)
  const [choice, setChoice] = useState<Record<MergeField, string>>({} as Record<MergeField, string>)
  const [busy, setBusy] = useState(false)

  // Default each field to the primary's value, or the first non-empty one.
  const defaults = (pid: string) => {
    const primary = contacts.find((c) => c.id === pid) ?? contacts[0]
    const next = {} as Record<MergeField, string>
    for (const { key } of FIELDS) {
      const pv = primary[key]
      next[key] = pv != null && pv !== '' && pv !== 0 ? primary.id : (contacts.find((c) => c[key] != null && c[key] !== '' && c[key] !== 0)?.id ?? primary.id)
    }
    return next
  }

  useEffect(() => {
    if (open && contacts.length) {
      setPrimaryId(contacts[0].id)
      setChoice(defaults(contacts[0].id))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, contacts.map((c) => c.id).join()])

  const display = (c: Contact, k: MergeField) => {
    const v = c[k]
    if (k === 'lead_status') return <StatusBadge status={v as string} />
    if (k === 'owner_id') return lookup(v as string)?.full_name ?? <span className="text-muted-foreground">Unassigned</span>
    if (k === 'deal_value') return v ? fmt.currency(v as number) : <span className="text-muted-foreground">—</span>
    if (k === 'source') return sourceLabel(v as string)
    return v === null || v === '' ? <span className="text-muted-foreground">—</span> : String(v)
  }

  const primary = contacts.find((c) => c.id === primaryId)
  const tagsUnion = useMemo(() => [...new Set(contacts.flatMap((c) => c.tags))], [contacts])

  const merge = async () => {
    if (!primary) return
    setBusy(true)
    const others = contacts.filter((c) => c.id !== primary.id)
    const patch: Partial<Contact> = { tags: tagsUnion }
    for (const { key } of FIELDS) {
      const src = contacts.find((c) => c.id === choice[key]) ?? primary
      ;(patch as Record<string, unknown>)[key] = src[key]
    }
    patch.custom = Object.assign({}, ...[...others].reverse().map((c) => c.custom), primary.custom)
    const seen = new Set<string>()
    patch.qualification = [...primary.qualification, ...others.flatMap((c) => c.qualification)].filter((q) => (seen.has(q.question) ? false : (seen.add(q.question), true)))
    patch.last_seen_at = [primary, ...others].map((c) => c.last_seen_at).filter(Boolean).sort().pop() ?? null
    patch.consent_sms = contacts.some((c) => c.consent_sms)
    patch.do_not_call = contacts.some((c) => c.do_not_call)

    const res = await run('Merge', ['contacts', ...LINKED], async (db) => {
      const ids = others.map((o) => o.id)
      await Promise.all(LINKED.map((t) => db.updateWhere(t, [f.in('contact_id', ids)], { contact_id: primary.id } as never)))
      await db.update('contacts', primary.id, patch)
      await Promise.all(ids.map((id) => db.update('contacts', id, { merged_into: primary.id })))
      return true
    })
    setBusy(false)
    if (res) {
      toast.success(`Merged ${others.length + 1} contacts into ${patch.name}`, { description: 'Channels, conversations, calls, deals, notes, tasks and comments now live on one profile.' })
      onOpenChange(false)
      onMerged?.(primary.id)
    }
  }

  const cols = contacts.length
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl" title="Merge contacts" description="Choose the primary record and which value to keep for each field. Everything linked to the duplicates moves to the primary.">
        <DialogBody>
          <div className="overflow-x-auto">
            <div className="grid min-w-[560px] gap-x-3" style={{ gridTemplateColumns: `130px repeat(${cols}, minmax(0, 1fr))` }}>
              <div />
              {contacts.map((c) => {
                const isP = c.id === primaryId
                return (
                  <button
                    key={c.id}
                    onClick={() => { setPrimaryId(c.id); setChoice(defaults(c.id)) }}
                    className={cn('relative mb-3 flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition', isP ? 'border-primary bg-primary-soft shadow-soft' : 'border-border hover:bg-muted')}
                    aria-pressed={isP}
                  >
                    {isP && (
                      <motion.span layoutId="merge-primary" className="absolute -top-2.5 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">
                        <Crown className="size-3" /> Primary
                      </motion.span>
                    )}
                    <Avatar name={c.name} size={40} />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{c.name}</div>
                      <div className="text-[11px] text-muted-foreground">Created {fmt.date(c.created_at)}</div>
                    </div>
                  </button>
                )
              })}
              {FIELDS.map(({ key, label }) => {
                const same = contacts.every((c) => String(c[key] ?? '') === String(contacts[0][key] ?? ''))
                return (
                  <div key={key} className="contents">
                    <div className="flex items-center border-t border-border/60 py-2 text-xs font-semibold text-muted-foreground">{label}</div>
                    {contacts.map((c) => {
                      const selected = choice[key] === c.id
                      return (
                        <label
                          key={c.id}
                          className={cn('flex cursor-pointer items-center gap-2 border-t border-border/60 px-2 py-2 text-sm transition', same && 'cursor-default', selected && !same && 'rounded-lg bg-accent-soft')}
                        >
                          <input
                            type="radio"
                            name={`merge-${key}`}
                            checked={selected}
                            disabled={same}
                            onChange={() => setChoice({ ...choice, [key]: c.id })}
                            className="size-4 shrink-0 accent-[var(--primary)]"
                          />
                          <span className="min-w-0 truncate">{display(c, key)}</span>
                        </label>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          </div>
          <div className="rounded-xl bg-muted/70 p-3 text-sm">
            <span className="font-semibold">Tags kept: </span>
            {tagsUnion.length ? tagsUnion.join(', ') : <span className="text-muted-foreground">none</span>}
            <p className="mt-1 text-xs text-muted-foreground">Custom properties and qualification answers are combined. The duplicate profiles are hidden and marked as merged.</p>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={merge} loading={busy}><GitMerge /> Merge {cols} contacts</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
