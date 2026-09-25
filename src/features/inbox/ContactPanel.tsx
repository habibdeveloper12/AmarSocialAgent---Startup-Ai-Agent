// Right panel: contact profile, linked channels, tags, lead data, AI qualification, custom
// properties, conversation history across channels and CRM sync status.

import { AnimatePresence, motion } from 'framer-motion'
import { Building2, Check, ChevronDown, CloudCog, ExternalLink, Mail, MapPin, Pencil, Phone, Plus, Sparkles, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { CHANNELS } from '@shared/channels.ts'
import { f } from '@shared/db.ts'
import type { Contact, LeadStatus } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { ChannelIcon } from '@/components/channel'
import { StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Avatar, Select } from '@/components/ui/form-controls'
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from '@/components/ui/overlays'
import { Badge, Input, Progress, Skeleton } from '@/components/ui/primitives'
import { useList, useRow, useUpdate } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt } from '@/lib/utils'

const LEAD_STATUSES: { value: LeadStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'unqualified', label: 'Unqualified' },
  { value: 'customer', label: 'Customer' },
  { value: 'lost', label: 'Lost' },
]

export function ContactPanel({ contactId, conversationId, onNavigate }: { contactId: string | null | undefined; conversationId: string; onNavigate?: () => void }) {
  const q = useRow('contacts', contactId)
  const c = q.data
  if (q.isLoading || !contactId) return <PanelSkeleton />
  if (!c) return <p className="p-6 text-sm text-muted-foreground">This contact is no longer available.</p>
  return <ContactDetails c={c} conversationId={conversationId} onNavigate={onNavigate} />
}

function ContactDetails({ c, conversationId, onNavigate }: { c: Contact; conversationId: string; onNavigate?: () => void }) {
  const { can, members } = useWorkspace()
  const canEdit = can('contacts.edit')
  const navigate = useNavigate()
  const update = useUpdate('contacts', { invalidate: ['contacts'] })
  const identitiesQ = useList('contact_identities', { filters: [f.eq('contact_id', c.id)] })
  const convsQ = useList('conversations', { filters: [f.eq('contact_id', c.id)], order: [{ column: 'last_message_at', ascending: false }] })
  const propsQ = useList('contact_properties')
  const tagsQ = useList('tags', { order: [{ column: 'name' }] })
  const patch = (p: Partial<Contact>) => update.mutate({ id: c.id, patch: p })

  const custom = Object.entries(c.custom).filter(([k, v]) => k !== 'avatar_colour' && v !== null && v !== '')
  const labelOf = (k: string) => propsQ.data?.find((p) => p.key === k)?.label ?? k.replace(/_/g, ' ')
  const tagColour = (name: string) => tagsQ.data?.find((t) => t.name === name)?.colour ?? 'var(--brand-neutral)'

  const editHint = canEdit ? undefined : permissionHint('contacts.edit')

  return (
    <div className="pb-6">
      <div className="flex flex-col items-center px-5 pb-4 pt-6 text-center">
        <Avatar name={c.name} src={c.avatar_url} size={64} />
        <h2 className="mt-3 text-base font-semibold">{c.name}</h2>
        <div className="mt-1 flex items-center gap-1.5">
          <StatusBadge status={c.lead_status} />
          {c.source && <Badge variant="outline" className="capitalize">{c.source.replace(/_/g, ' ')}</Badge>}
        </div>
        <div className="mt-4 w-full space-y-1.5 text-left text-sm">
          <InfoRow icon={<Mail />} value={c.email} href={c.email ? `mailto:${c.email}` : undefined} />
          <InfoRow icon={<Phone />} value={c.phone} href={c.phone ? `tel:${c.phone.replace(/\s/g, '')}` : undefined} />
          <InfoRow icon={<MapPin />} value={c.city} />
          <InfoRow icon={<Building2 />} value={c.company} />
        </div>
        <Button variant="link" size="sm" className="mt-2 text-xs" onClick={() => { navigate(`/contacts/${c.id}`); onNavigate?.() }}>
          Open full contact record <ExternalLink className="!size-3" />
        </Button>
      </div>

      <Section title="Channels" count={identitiesQ.data?.length}>
        {identitiesQ.isLoading ? <Skeleton className="h-8" /> : (
          <ul className="space-y-1.5">
            {(identitiesQ.data ?? []).map((i) => (
              <li key={i.id} className="flex items-center gap-2 text-sm">
                <ChannelIcon type={i.channel_type} size={22} />
                <span className="min-w-0 flex-1 truncate">{i.handle || i.external_id}</span>
                <span className="text-xs text-muted-foreground">{CHANNELS[i.channel_type].shortLabel}</span>
              </li>
            ))}
            {identitiesQ.data?.length === 0 && <li className="text-sm text-muted-foreground">No linked channels.</li>}
          </ul>
        )}
      </Section>

      <Section title="Tags">
        <div className="flex flex-wrap gap-1.5">
          {c.tags.map((t) => (
            <span key={t} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface py-0.5 pl-2 pr-1 text-xs font-medium">
              <span className="size-2 rounded-full" style={{ background: tagColour(t) }} />
              {t}
              <button aria-label={`Remove tag ${t}`} disabled={!canEdit} onClick={() => patch({ tags: c.tags.filter((x) => x !== t) })} className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40">
                <X className="size-3" />
              </button>
            </span>
          ))}
          <TagAdder existing={c.tags} options={(tagsQ.data ?? []).map((t) => ({ name: t.name, colour: t.colour }))} disabled={!canEdit} onAdd={(t) => patch({ tags: [...c.tags, t] })} />
        </div>
      </Section>

      <Section title="Lead">
        <div className="space-y-3">
          <Row label="Status">
            <Tooltip content={editHint}>
              <span className="block w-40">
                <Select value={c.lead_status} onValueChange={(v) => patch({ lead_status: v as LeadStatus })} options={LEAD_STATUSES} disabled={!canEdit} triggerClassName="h-8 text-[13px]" aria-label="Lead status" />
              </span>
            </Tooltip>
          </Row>
          <Row label="Lead score">
            <div className="flex w-40 items-center gap-2">
              <Progress value={c.lead_score} className="h-1.5 flex-1" />
              <span className="w-7 text-right text-sm font-semibold tabular-nums">{c.lead_score}</span>
            </div>
          </Row>
          <Row label="Deal value">
            <DealValue value={c.deal_value} disabled={!canEdit} onSave={(v) => patch({ deal_value: v })} />
          </Row>
          <Row label="Owner">
            <Tooltip content={editHint}>
              <span className="block w-40">
                <Select
                  value={c.owner_id ?? 'none'}
                  onValueChange={(v) => patch({ owner_id: v === 'none' ? null : v })}
                  options={[{ value: 'none', label: 'No owner' }, ...members.filter((m) => m.role !== 'viewer').map((m) => ({ value: m.user_id, label: m.profile?.full_name ?? 'Member' }))]}
                  disabled={!canEdit}
                  triggerClassName="h-8 text-[13px]"
                  aria-label="Contact owner"
                />
              </span>
            </Tooltip>
          </Row>
        </div>
      </Section>

      <Section title="AI qualification" icon={<Sparkles className="size-3.5" />} count={c.qualification.length || undefined}>
        {c.qualification.length === 0 ? (
          <p className="text-sm text-muted-foreground">The AI agent hasn’t captured any qualification answers yet.</p>
        ) : (
          <dl className="space-y-2.5">
            {c.qualification.map((qa, i) => (
              <div key={i} className="rounded-lg bg-accent-soft/60 px-3 py-2">
                <dt className="text-xs text-muted-foreground">{qa.question}</dt>
                <dd className="text-sm font-medium">{qa.answer}</dd>
              </div>
            ))}
          </dl>
        )}
      </Section>

      <Section title="Properties" defaultOpen={custom.length > 0}>
        {custom.length === 0 ? <p className="text-sm text-muted-foreground">No custom properties set.</p> : (
          <dl className="space-y-2">
            {custom.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 text-sm">
                <dt className="capitalize text-muted-foreground">{labelOf(k)}</dt>
                <dd className="text-right font-medium">{typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v)}</dd>
              </div>
            ))}
          </dl>
        )}
      </Section>

      <Section title="Conversations" count={convsQ.data?.length}>
        {convsQ.isLoading ? <Skeleton className="h-12" /> : (
          <ul className="space-y-1">
            {(convsQ.data ?? []).map((cv) => (
              <li key={cv.id}>
                <button
                  onClick={() => { navigate(`/inbox/${cv.id}`); onNavigate?.() }}
                  className={cn('flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition hover:bg-muted', cv.id === conversationId && 'bg-primary-soft hover:bg-primary-soft')}
                  aria-current={cv.id === conversationId ? 'true' : undefined}
                >
                  <ChannelIcon type={cv.channel_type} size={24} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{cv.subject ?? CHANNELS[cv.channel_type].shortLabel}</span>
                    <span className="block truncate text-xs text-muted-foreground">{cv.last_message_preview}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-[11px] text-muted-foreground">{fmt.short(cv.last_message_at)}</span>
                    {cv.id === conversationId ? <span className="text-[10px] font-semibold text-[#a4460b] dark:text-secondary">Viewing</span> : <StatusBadge status={cv.status} className="px-1.5 py-0 text-[10px]" />}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="CRM sync" icon={<CloudCog className="size-3.5" />}>
        <div className="flex items-center gap-3 rounded-lg border border-border/70 px-3 py-2.5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-xs font-bold capitalize">{c.crm_sync.provider.slice(0, 2)}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium capitalize">{c.crm_sync.provider === 'hubspot' ? 'HubSpot' : c.crm_sync.provider}</span>
            <span className="block text-xs text-muted-foreground">
              {c.crm_sync.status === 'synced' ? `Synced ${fmt.relative(c.crm_sync.synced_at)}` : c.crm_sync.status === 'pending' ? 'Waiting for next sync' : c.crm_sync.status === 'error' ? 'Last sync failed — check the integration' : 'Sync turned off'}
              {c.crm_sync.external_id && ` · #${c.crm_sync.external_id}`}
            </span>
          </span>
          <Badge variant={c.crm_sync.status === 'synced' ? 'success' : c.crm_sync.status === 'pending' ? 'warning' : c.crm_sync.status === 'error' ? 'danger' : 'muted'} className="capitalize">{c.crm_sync.status}</Badge>
        </div>
      </Section>
    </div>
  )
}

function InfoRow({ icon, value, href }: { icon: ReactNode; value: string | null; href?: string }) {
  return (
    <div className="flex items-center gap-2.5 text-[13px] [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground">
      {icon}
      {value ? (href ? <a href={href} className="truncate text-[#2b6cb0] hover:underline dark:text-accent">{value}</a> : <span className="truncate">{value}</span>) : <span className="text-muted-foreground">—</span>}
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[13px] text-muted-foreground">{label}</span>
      {children}
    </div>
  )
}

function Section({ title, count, icon, children, defaultOpen = true }: { title: string; count?: number; icon?: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="border-t border-border/60 px-5">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2 py-3 text-left">
        <span className="flex flex-1 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {icon}
          {title}
          {count != null && <span className="rounded-full bg-muted px-1.5 text-[10px]">{count}</span>}
        </span>
        <ChevronDown className={cn('size-4 text-muted-foreground transition-transform', !open && '-rotate-90')} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }} className="overflow-hidden">
            <div className="pb-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

function TagAdder({ existing, options, disabled, onAdd }: { existing: string[]; options: { name: string; colour: string }[]; disabled: boolean; onAdd: (t: string) => void }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const avail = options.filter((o) => !existing.includes(o.name) && o.name.toLowerCase().includes(q.toLowerCase()))
  const custom = q.trim() && !options.some((o) => o.name.toLowerCase() === q.trim().toLowerCase()) && !existing.includes(q.trim())
  const add = (t: string) => {
    onAdd(t)
    setQ('')
    setOpen(false)
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip content={disabled ? permissionHint('contacts.edit') : undefined}>
        <PopoverTrigger asChild disabled={disabled}>
          <button className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2 py-0.5 text-xs font-medium text-muted-foreground transition hover:border-primary hover:text-foreground disabled:opacity-50">
            <Plus className="size-3" /> Add tag
          </button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent className="w-56 p-2">
        <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search or create…" className="h-8 text-[13px]" onKeyDown={(e) => { if (e.key === 'Enter' && (avail[0] || custom)) add(avail[0]?.name ?? q.trim()) }} />
        <div className="mt-1.5 max-h-48 overflow-y-auto">
          {avail.map((o) => (
            <button key={o.name} onClick={() => add(o.name)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted">
              <span className="size-2 rounded-full" style={{ background: o.colour }} /> {o.name}
            </button>
          ))}
          {custom && (
            <button onClick={() => add(q.trim())} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted">
              <Plus className="size-3.5" /> Create “{q.trim()}”
            </button>
          )}
          {!avail.length && !custom && <p className="px-2 py-1.5 text-xs text-muted-foreground">No more tags.</p>}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function DealValue({ value, disabled, onSave }: { value: number; disabled: boolean; onSave: (v: number) => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(String(value))
  if (editing) {
    const save = () => {
      const n = Number(draft.replace(/[^0-9.]/g, ''))
      if (!Number.isNaN(n)) onSave(n)
      setEditing(false)
    }
    return (
      <div className="flex w-40 items-center gap-1">
        <Input autoFocus inputMode="decimal" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false) }} className="h-8 text-[13px]" aria-label="Deal value (AUD)" />
        <Button size="icon-sm" variant="ghost" onClick={save} aria-label="Save deal value"><Check /></Button>
      </div>
    )
  }
  return (
    <Tooltip content={disabled ? permissionHint('contacts.edit') : 'Edit deal value'}>
      <button
        disabled={disabled}
        onClick={() => { setDraft(String(value)); setEditing(true) }}
        className="group inline-flex w-40 items-center justify-end gap-1.5 rounded-md px-1 py-1 text-sm font-semibold tabular-nums transition hover:bg-muted disabled:hover:bg-transparent"
      >
        {fmt.currency(value)}
        <Pencil className="size-3 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
      </button>
    </Tooltip>
  )
}

function PanelSkeleton() {
  return (
    <div className="space-y-4 p-5">
      <div className="flex flex-col items-center gap-3"><Skeleton className="size-16 rounded-full" /><Skeleton className="h-4 w-32" /><Skeleton className="h-3 w-24" /></div>
      {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
    </div>
  )
}
