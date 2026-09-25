// Side panels on the contact profile: details, channels, tags, custom properties, qualification, CRM sync, deals, tasks.

import { AnimatePresence, motion } from 'framer-motion'
import { Briefcase, CalendarClock, Check, ClipboardList, Cloud, Pencil, Plus, RefreshCw, Sparkles, Tags, Trash2, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { CHANNELS } from '@shared/channels.ts'
import type { Channel, Contact, ContactIdentity, ContactProperty, Deal, LeadStatus, Pipeline, Tag, Task } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { ChannelIcon } from '@/components/channel'
import { EmptyState, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Avatar, Checkbox, Select, Switch } from '@/components/ui/form-controls'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, Tooltip } from '@/components/ui/overlays'
import { Badge, Card, Field, Input, Skeleton } from '@/components/ui/primitives'
import { useMemberLookup, useRemove, useUpdate } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt } from '@/lib/utils'
import { LEAD_STATUSES, SOURCES, sourceLabel } from './lib'

export function Panel({ title, icon: Icon, action, children, className }: { title: string; icon: typeof Tags; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={className}>
      <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Icon className="size-4 text-muted-foreground" />{title}</h3>
        {action}
      </div>
      <div className="px-4 pb-4">{children}</div>
    </Card>
  )
}

// ─── Details (editable) ────────────────────────────────────────────────────
export function DetailsPanel({ contact }: { contact: Contact }) {
  const { can, members } = useWorkspace()
  const update = useUpdate('contacts', { success: 'Contact updated' })
  const quiet = useUpdate('contacts')
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(contact)
  const canEdit = can('contacts.edit')
  useEffect(() => { if (!editing) setForm(contact) }, [contact, editing])

  const save = () => {
    update.mutate(
      { id: contact.id, patch: { name: form.name.trim() || contact.name, email: form.email || null, phone: form.phone || null, company: form.company || null, city: form.city || null, source: form.source, lead_score: Math.max(0, Math.min(100, Number(form.lead_score) || 0)), deal_value: Number(form.deal_value) || 0 } },
      { onSuccess: () => setEditing(false) },
    )
  }

  const row = (label: string, value: ReactNode) => (
    <div className="flex items-start justify-between gap-3 py-1.5 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right font-medium">{value || <span className="font-normal text-muted-foreground">—</span>}</dd>
    </div>
  )

  return (
    <Panel
      title="Details"
      icon={Pencil}
      action={
        editing ? (
          <div className="flex gap-1">
            <Button size="icon-sm" variant="ghost" aria-label="Cancel editing" onClick={() => setEditing(false)}><X /></Button>
            <Button size="icon-sm" aria-label="Save details" onClick={save} loading={update.isPending}>{!update.isPending && <Check />}</Button>
          </div>
        ) : (
          <Tooltip content={canEdit ? 'Edit details' : permissionHint('contacts.edit')}>
            <span><Button size="icon-sm" variant="ghost" aria-label="Edit details" onClick={() => setEditing(true)} disabled={!canEdit}><Pencil /></Button></span>
          </Tooltip>
        )
      }
    >
      <div className="mb-3 grid grid-cols-2 gap-2">
        <Field label="Status">
          <Select aria-label="Lead status" triggerClassName="h-9" value={contact.lead_status} disabled={!canEdit} onValueChange={(v) => quiet.mutate({ id: contact.id, patch: { lead_status: v as LeadStatus } })} options={LEAD_STATUSES.map((s) => ({ value: s.value, label: <StatusBadge status={s.value} /> }))} />
        </Field>
        <Field label="Owner">
          <Select aria-label="Owner" triggerClassName="h-9" value={contact.owner_id ?? 'none'} disabled={!canEdit} onValueChange={(v) => quiet.mutate({ id: contact.id, patch: { owner_id: v === 'none' ? null : v } })} options={[{ value: 'none', label: 'Unassigned' }, ...members.filter((m) => m.role !== 'viewer').map((m) => ({ value: m.user_id, label: m.profile?.full_name ?? 'Member' }))]} />
        </Field>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {editing ? (
          <motion.div key="edit" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-2.5">
            <Field label="Name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Email"><Input type="email" value={form.email ?? ''} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Phone"><Input value={form.phone ?? ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Company"><Input value={form.company ?? ''} onChange={(e) => setForm({ ...form, company: e.target.value })} /></Field>
              <Field label="City"><Input value={form.city ?? ''} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
              <Field label="Lead score"><Input type="number" min={0} max={100} value={form.lead_score} onChange={(e) => setForm({ ...form, lead_score: Number(e.target.value) })} /></Field>
              <Field label="Deal value"><Input type="number" min={0} value={form.deal_value} onChange={(e) => setForm({ ...form, deal_value: Number(e.target.value) })} /></Field>
            </div>
            <Field label="Source"><Select aria-label="Source" value={form.source} onValueChange={(v) => setForm({ ...form, source: v })} options={[...new Set([...SOURCES, form.source])].map((s) => ({ value: s, label: sourceLabel(s) }))} /></Field>
          </motion.div>
        ) : (
          <motion.dl key="view" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="divide-y divide-border/60">
            {row('Email', contact.email && <a className="text-[#2b6cb0] hover:underline dark:text-accent" href={`mailto:${contact.email}`}>{contact.email}</a>)}
            {row('Phone', contact.phone)}
            {row('Company', contact.company)}
            {row('City', contact.city)}
            {row('Deal value', contact.deal_value ? fmt.currency(contact.deal_value) : null)}
            {row('Source', sourceLabel(contact.source))}
            {row('Created', fmt.date(contact.created_at))}
            {row('Last seen', fmt.relative(contact.last_seen_at))}
          </motion.dl>
        )}
      </AnimatePresence>
      <div className="mt-3 space-y-2 border-t border-border/60 pt-3">
        <label className="flex items-center justify-between gap-2 text-sm">
          <span>SMS marketing consent</span>
          <Switch checked={contact.consent_sms} disabled={!canEdit} onCheckedChange={(v) => quiet.mutate({ id: contact.id, patch: { consent_sms: v } })} aria-label="SMS marketing consent" />
        </label>
        <label className="flex items-center justify-between gap-2 text-sm">
          <span>Do not call</span>
          <Switch checked={contact.do_not_call} disabled={!canEdit} onCheckedChange={(v) => quiet.mutate({ id: contact.id, patch: { do_not_call: v } })} aria-label="Do not call" />
        </label>
      </div>
    </Panel>
  )
}

// ─── Channels ──────────────────────────────────────────────────────────────
export function ChannelsPanel({ identities, channels, loading }: { identities: ContactIdentity[]; channels: Channel[]; loading: boolean }) {
  return (
    <Panel title="Linked channels" icon={Sparkles}>
      {loading ? <Skeleton className="h-16 w-full" /> : !identities.length ? (
        <p className="text-sm text-muted-foreground">No channel identities yet. They’re linked when this person messages or comments.</p>
      ) : (
        <ul className="space-y-2">
          {identities.map((i) => {
            const ch = channels.find((c) => c.id === i.channel_id)
            return (
              <li key={i.id} className="flex items-center gap-3 rounded-lg bg-muted/60 px-2.5 py-2">
                <ChannelIcon type={i.channel_type} size={28} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{i.handle || i.external_id}</div>
                  <div className="truncate text-xs text-muted-foreground">{CHANNELS[i.channel_type].shortLabel}{ch ? ` · ${ch.name}` : ''}</div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

// ─── Tags ──────────────────────────────────────────────────────────────────
export function TagsPanel({ contact, tags }: { contact: Contact; tags: Tag[] }) {
  const { can } = useWorkspace()
  const update = useUpdate('contacts')
  const colour = (n: string) => tags.find((t) => t.name === n)?.colour ?? 'var(--muted-foreground)'
  const canEdit = can('contacts.edit')
  const available = tags.filter((t) => !contact.tags.includes(t.name))
  return (
    <Panel
      title="Tags"
      icon={Tags}
      action={
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon-sm" variant="ghost" aria-label="Add tag" disabled={!canEdit || !available.length}><Plus /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="max-h-72 overflow-y-auto">
            <DropdownMenuLabel>Add tag</DropdownMenuLabel>
            {available.map((t) => (
              <DropdownMenuItem key={t.id} onSelect={() => update.mutate({ id: contact.id, patch: { tags: [...contact.tags, t.name] } })}>
                <span className="size-2.5 rounded-full" style={{ background: t.colour }} />{t.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      }
    >
      {!contact.tags.length ? <p className="text-sm text-muted-foreground">No tags yet.</p> : (
        <div className="flex flex-wrap gap-1.5">
          <AnimatePresence initial={false}>
            {contact.tags.map((t) => (
              <motion.span key={t} layout initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} className="inline-flex items-center gap-1.5 rounded-full border border-border py-0.5 pl-2 pr-1 text-xs font-medium">
                <span className="size-2 rounded-full" style={{ background: colour(t) }} />
                {t}
                <button aria-label={`Remove tag ${t}`} disabled={!canEdit} onClick={() => update.mutate({ id: contact.id, patch: { tags: contact.tags.filter((x) => x !== t) } })} className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40">
                  <X className="size-3" />
                </button>
              </motion.span>
            ))}
          </AnimatePresence>
        </div>
      )}
    </Panel>
  )
}

// ─── Custom properties ────────────────────────────────────────────────────
export function PropertiesPanel({ contact, properties, loading }: { contact: Contact; properties: ContactProperty[]; loading: boolean }) {
  const { can } = useWorkspace()
  const update = useUpdate('contacts', { success: 'Saved' })
  const canEdit = can('contacts.edit')
  const setValue = (key: string, value: string | number | boolean | null) => {
    if ((contact.custom[key] ?? null) === value) return
    update.mutate({ id: contact.id, patch: { custom: { ...contact.custom, [key]: value } } })
  }
  return (
    <Panel title="Custom properties" icon={ClipboardList}>
      {loading ? <Skeleton className="h-24 w-full" /> : !properties.length ? (
        <p className="text-sm text-muted-foreground">No custom properties defined. Admins can add them in Settings → Properties.</p>
      ) : (
        <div className="space-y-2.5">
          {properties.map((p) => {
            const v = contact.custom[p.key]
            return (
              <Field key={p.id} label={p.label}>
                {p.type === 'boolean' ? (
                  <div className="flex h-9 items-center"><Switch aria-label={p.label} checked={v === true || v === 'true' || v === 'Yes'} disabled={!canEdit} onCheckedChange={(x) => setValue(p.key, x)} /></div>
                ) : p.type === 'select' ? (
                  <Select aria-label={p.label} triggerClassName="h-9" value={v != null ? String(v) : undefined} placeholder="Not set" disabled={!canEdit} onValueChange={(x) => setValue(p.key, x)} options={[...new Set([...p.options, ...(v != null && v !== '' ? [String(v)] : [])])].map((o) => ({ value: o, label: o }))} />
                ) : (
                  <Input
                    key={`${p.key}-${String(v ?? '')}`}
                    aria-label={p.label}
                    className="h-9"
                    type={p.type === 'number' ? 'number' : p.type === 'date' ? 'date' : 'text'}
                    defaultValue={v != null ? String(v) : ''}
                    disabled={!canEdit}
                    placeholder="Not set"
                    onBlur={(e) => setValue(p.key, e.target.value === '' ? null : p.type === 'number' ? Number(e.target.value) : e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  />
                )}
              </Field>
            )
          })}
        </div>
      )}
    </Panel>
  )
}

// ─── Qualification + CRM sync ──────────────────────────────────────────────
export function QualificationPanel({ contact }: { contact: Contact }) {
  return (
    <Panel title="AI qualification" icon={Sparkles}>
      {!contact.qualification.length ? (
        <p className="text-sm text-muted-foreground">No qualification answers yet. The AI agent records them as it chats.</p>
      ) : (
        <dl className="space-y-2.5">
          {contact.qualification.map((q, i) => (
            <div key={i} className="rounded-lg bg-muted/60 px-3 py-2">
              <dt className="text-xs text-muted-foreground">{q.question}</dt>
              <dd className="text-sm font-medium">{q.answer}</dd>
            </div>
          ))}
        </dl>
      )}
    </Panel>
  )
}

export function CrmPanel({ contact }: { contact: Contact }) {
  const { can } = useWorkspace()
  const update = useUpdate('contacts', { success: `Synced to ${contact.crm_sync.provider}` })
  const s = contact.crm_sync
  const variant = s.status === 'synced' ? 'success' : s.status === 'pending' ? 'warning' : s.status === 'error' ? 'danger' : 'muted'
  return (
    <Panel
      title="CRM sync"
      icon={Cloud}
      action={
        <Button size="sm" variant="ghost" disabled={!can('contacts.edit')} loading={update.isPending} onClick={() => update.mutate({ id: contact.id, patch: { crm_sync: { ...s, status: 'synced', synced_at: new Date().toISOString(), external_id: s.external_id ?? `hs_${Math.floor(Math.random() * 9e5 + 1e5)}` } } })}>
          {!update.isPending && <RefreshCw />} Sync now
        </Button>
      }
    >
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium">{s.provider}</span>
        <Badge variant={variant}><span className="size-1.5 rounded-full bg-current" />{s.status === 'off' ? 'Not syncing' : s.status[0].toUpperCase() + s.status.slice(1)}</Badge>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {s.status === 'error' ? 'Last sync failed — check the HubSpot integration.' : s.synced_at ? `Last synced ${fmt.relative(s.synced_at)}` : 'Not synced yet'}
        {s.external_id && ` · ID ${s.external_id}`}
      </p>
    </Panel>
  )
}

// ─── Deals ─────────────────────────────────────────────────────────────────
export function DealsPanel({ deals, pipeline, onAdd, loading }: { deals: Deal[]; pipeline: Pipeline | undefined; onAdd: () => void; loading: boolean }) {
  const { can } = useWorkspace()
  const lookup = useMemberLookup()
  return (
    <Panel title="Deals" icon={Briefcase} action={<Button size="icon-sm" variant="ghost" aria-label="Add deal" onClick={onAdd} disabled={!can('contacts.edit') || !pipeline}><Plus /></Button>}>
      {loading ? <Skeleton className="h-16 w-full" /> : !deals.length ? (
        <EmptyState compact icon={Briefcase} title="No deals" description="Track an opportunity for this contact." className="py-4" action={<Button size="sm" variant="outline" onClick={onAdd} disabled={!can('contacts.edit') || !pipeline}><Plus /> Add deal</Button>} />
      ) : (
        <ul className="space-y-2">
          {deals.map((d) => {
            const stage = pipeline?.stages.find((s) => s.id === d.stage_id)
            return (
              <li key={d.id} className="rounded-lg border border-border/70 p-2.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-semibold leading-snug">{d.title}</span>
                  <span className="text-sm font-bold tabular-nums">{fmt.currency(d.value)}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {stage && <span className="inline-flex items-center gap-1 font-medium text-foreground"><span className="size-2 rounded-full" style={{ background: stage.colour }} />{stage.name}</span>}
                  {d.expected_close && <span className="inline-flex items-center gap-1"><CalendarClock className="size-3" />{fmt.date(d.expected_close, 'd MMM')}</span>}
                  {d.owner_id && <span>· {lookup(d.owner_id)?.full_name}</span>}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

// ─── Tasks ─────────────────────────────────────────────────────────────────
export function TasksPanel({ tasks, loading }: { tasks: Task[]; loading: boolean }) {
  const { can, members } = useWorkspace()
  const lookup = useMemberLookup()
  const update = useUpdate('tasks')
  const remove = useRemove('tasks', { success: 'Task deleted' })
  const [showDone, setShowDone] = useState(false)
  const canEdit = can('contacts.edit')
  const open = tasks.filter((t) => !t.done).sort((a, b) => (a.due_at ?? '9').localeCompare(b.due_at ?? '9'))
  const done = tasks.filter((t) => t.done)
  const list = showDone ? [...open, ...done] : open

  return (
    <Panel title={`Tasks${open.length ? ` · ${open.length} open` : ''}`} icon={ClipboardList} action={done.length > 0 && <Button size="sm" variant="ghost" onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide' : 'Show'} done ({done.length})</Button>}>
      {loading ? <Skeleton className="h-16 w-full" /> : !list.length ? (
        <p className="text-sm text-muted-foreground">{done.length ? 'All tasks complete. Nice work!' : 'No tasks yet. Add one from the timeline composer.'}</p>
      ) : (
        <ul className="space-y-1.5">
          <AnimatePresence initial={false}>
            {list.map((t) => {
              const overdue = !t.done && t.due_at && new Date(t.due_at) < new Date()
              return (
                <motion.li key={t.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }} className="group flex items-start gap-2.5 rounded-lg px-1.5 py-1.5 hover:bg-muted/60">
                  <Checkbox className="mt-0.5" aria-label={`Mark “${t.title}” ${t.done ? 'not done' : 'done'}`} checked={t.done} disabled={!canEdit} onCheckedChange={(v) => update.mutate({ id: t.id, patch: { done: !!v } })} />
                  <div className="min-w-0 flex-1">
                    <p className={cn('text-sm font-medium leading-snug', t.done && 'text-muted-foreground line-through')}>{t.title}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {t.due_at && <span className={cn('inline-flex items-center gap-1', overdue && 'font-semibold text-danger')}><CalendarClock className="size-3" />{overdue ? 'Overdue · ' : 'Due '}{fmt.date(t.due_at, 'd MMM')}</span>}
                      <Select
                        aria-label="Assignee"
                        triggerClassName="h-6 w-auto gap-1 border-0 bg-transparent px-1 text-xs text-muted-foreground"
                        value={t.assignee_id ?? 'none'}
                        disabled={!canEdit}
                        onValueChange={(v) => update.mutate({ id: t.id, patch: { assignee_id: v === 'none' ? null : v } })}
                        options={[{ value: 'none', label: 'Unassigned' }, ...members.filter((m) => m.role !== 'viewer').map((m) => ({ value: m.user_id, label: m.profile?.full_name ?? 'Member' }))]}
                      />
                    </div>
                  </div>
                  {t.assignee_id && <Avatar name={lookup(t.assignee_id)?.full_name ?? '?'} size={22} />}
                  <Button size="icon-sm" variant="ghost" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label="Delete task" disabled={!canEdit} onClick={() => remove.mutate(t.id)}><Trash2 /></Button>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      )}
    </Panel>
  )
}
