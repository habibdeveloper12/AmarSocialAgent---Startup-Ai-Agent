import { Ban, PhoneOff, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Contact, LeadStatus } from '@shared/types.ts'
import { EmptyState, ListSkeleton } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Checkbox, Select } from '@/components/ui/form-controls'
import { Badge, Input } from '@/components/ui/primitives'
import { cn, fmt } from '@/lib/utils'
import { ineligibleReason } from '../lib'

const STATUSES: LeadStatus[] = ['new', 'contacted', 'qualified', 'unqualified', 'customer', 'lost']

export function ContactPicker({ contacts, loading, value, onChange, dnc, disabled }: { contacts: Contact[]; loading: boolean; value: string[]; onChange: (ids: string[]) => void; dnc: string[]; disabled?: boolean }) {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [tag, setTag] = useState('all')
  const tags = useMemo(() => [...new Set(contacts.flatMap((c) => c.tags))].sort(), [contacts])
  const selected = new Set(value)

  const matching = useMemo(() => {
    const term = q.trim().toLowerCase()
    return contacts.filter((c) => {
      if (status !== 'all' && c.lead_status !== status) return false
      if (tag !== 'all' && !c.tags.includes(tag)) return false
      if (term && !`${c.name} ${c.phone ?? ''} ${c.company ?? ''} ${c.city ?? ''}`.toLowerCase().includes(term)) return false
      return true
    })
  }, [contacts, q, status, tag])
  const eligible = matching.filter((c) => !ineligibleReason(c, dnc))
  const blocked = matching.length - eligible.length
  const allOn = eligible.length > 0 && eligible.every((c) => selected.has(c.id))

  const toggleAll = () => {
    const ids = new Set(value)
    if (allOn) eligible.forEach((c) => ids.delete(c.id))
    else eligible.forEach((c) => ids.add(c.id))
    onChange([...ids])
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_160px_160px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search contacts" className="pl-9" aria-label="Search contacts" />
        </div>
        <Select aria-label="Lead status" value={status} onValueChange={setStatus} options={[{ value: 'all', label: 'Any status' }, ...STATUSES.map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))]} />
        <Select aria-label="Tag" value={tag} onValueChange={setTag} options={[{ value: 'all', label: 'Any tag' }, ...tags.map((t) => ({ value: t, label: `#${t}` }))]} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          <span className="font-semibold text-foreground">{fmt.number(value.length)}</span> selected · {fmt.number(eligible.length)} eligible in this filter
          {blocked > 0 && <> · <span className="inline-flex items-center gap-1"><Ban className="size-3" aria-hidden />{blocked} excluded (do not call / no number)</span></>}
        </span>
        <div className="flex gap-1">
          {value.length > 0 && <Button variant="ghost" size="sm" disabled={disabled} onClick={() => onChange([])}>Clear</Button>}
          <Button variant="outline" size="sm" disabled={disabled || !eligible.length} onClick={toggleAll}>{allOn ? 'Deselect matching' : `Select all ${eligible.length}`}</Button>
        </div>
      </div>
      <div className="max-h-72 overflow-y-auto rounded-xl border border-border/70">
        {loading ? (
          <div className="p-4"><ListSkeleton rows={4} /></div>
        ) : !matching.length ? (
          <EmptyState compact icon={Search} title="No contacts match" description="Try a different search or filter." action={<Button size="sm" variant="outline" onClick={() => { setQ(''); setStatus('all'); setTag('all') }}>Clear filters</Button>} />
        ) : (
          <ul className="divide-y divide-border/60">
            {matching.slice(0, 200).map((c) => {
              const reason = ineligibleReason(c, dnc)
              const id = `cp-${c.id}`
              return (
                <li key={c.id} className={cn('flex items-center gap-3 px-3 py-2', reason && 'opacity-60')}>
                  <Checkbox
                    id={id}
                    checked={selected.has(c.id)}
                    disabled={disabled || !!reason}
                    onCheckedChange={(v) => onChange(v ? [...value, c.id] : value.filter((x) => x !== c.id))}
                  />
                  <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
                    <span className="block truncate text-sm font-medium">{c.name}</span>
                    <span className="block truncate text-xs tabular-nums text-muted-foreground">{c.phone ?? 'No phone'}{c.city ? ` · ${c.city}` : ''}</span>
                  </label>
                  {reason ? <Badge variant="danger"><PhoneOff />{reason}</Badge> : <Badge variant="muted" className="capitalize">{c.lead_status}</Badge>}
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {matching.length > 200 && <p className="text-xs text-muted-foreground">Showing the first 200 — use “Select all” to include every eligible match.</p>}
    </div>
  )
}
