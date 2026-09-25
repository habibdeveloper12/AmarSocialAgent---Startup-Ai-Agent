import { AnimatePresence, motion } from 'framer-motion'
import {
  Bot, CheckCircle2, Circle, ClipboardList, ExternalLink, FileText, History, Megaphone, MessageSquare, MessagesSquare, Phone, PhoneIncoming,
  PhoneOutgoing, StickyNote, UserRound,
} from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CHANNELS } from '@shared/channels.ts'
import type { Call, Comment, Conversation, LeadForm, LeadSubmission, Message, Note, Task } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { ChannelIcon } from '@/components/channel'
import { EmptyState, ListSkeleton, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Avatar, Segmented, Select } from '@/components/ui/form-controls'
import { Tooltip } from '@/components/ui/overlays'
import { Badge, Card, Input, Textarea } from '@/components/ui/primitives'
import { useInsert, useMemberLookup } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt } from '@/lib/utils'

type Kind = 'message' | 'comment' | 'call' | 'lead' | 'note' | 'task'
interface Ev {
  id: string
  kind: Kind
  at: string
  node: ReactNode
}

const KIND_META: Record<Kind, { label: string; icon: typeof MessageSquare; cls: string }> = {
  message: { label: 'Messages', icon: MessagesSquare, cls: 'bg-accent-soft text-[#245e93] dark:text-accent' },
  comment: { label: 'Comments', icon: MessageSquare, cls: 'bg-primary-soft text-[#a4460b] dark:text-secondary' },
  call: { label: 'Calls', icon: Phone, cls: 'bg-success-soft text-[#1f6e4a] dark:text-[#7fd8ad]' },
  lead: { label: 'Ad leads', icon: Megaphone, cls: 'bg-warning-soft text-[#7a5500] dark:text-[#f5cf6e]' },
  note: { label: 'Notes', icon: StickyNote, cls: 'bg-note text-foreground' },
  task: { label: 'Tasks', icon: ClipboardList, cls: 'bg-muted text-foreground' },
}

const OUTCOME_LABEL: Record<string, string> = {
  booked: 'Booked', qualified: 'Qualified', callback: 'Callback requested', not_interested: 'Not interested', voicemail: 'Voicemail', transferred: 'Transferred', no_answer: 'No answer', resolved: 'Resolved',
}

export interface TimelineData {
  conversations: Conversation[]
  messages: Message[]
  comments: Comment[]
  calls: Call[]
  leads: LeadSubmission[]
  forms: LeadForm[]
  notes: Note[]
  tasks: Task[]
}

export function Timeline({ contactId, data, loading }: { contactId: string; data: TimelineData; loading: boolean }) {
  const lookup = useMemberLookup()
  const [filter, setFilter] = useState<Kind | 'all'>('all')
  const [limit, setLimit] = useState(25)

  const events = useMemo(() => {
    const evs: Ev[] = []
    // Messages grouped per conversation per day so the timeline stays scannable.
    const convById = new Map(data.conversations.map((c) => [c.id, c]))
    const groups = new Map<string, Message[]>()
    for (const m of data.messages) {
      if (m.kind === 'note') continue
      const k = `${m.conversation_id}|${m.created_at.slice(0, 10)}`
      groups.set(k, [...(groups.get(k) ?? []), m])
    }
    for (const [k, msgs] of groups) {
      const conv = convById.get(k.split('|')[0])
      if (!conv) continue
      const sorted = [...msgs].sort((a, b) => a.created_at.localeCompare(b.created_at))
      evs.push({
        id: `m-${k}`, kind: 'message', at: sorted[sorted.length - 1].created_at,
        node: (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <ChannelIcon type={conv.channel_type} size={18} rounded="full" />
              <span className="text-sm font-semibold">{sorted.length} message{sorted.length === 1 ? '' : 's'} on {CHANNELS[conv.channel_type].shortLabel}</span>
              {conv.subject && <Badge variant="muted">{conv.subject}</Badge>}
              <Link to={`/inbox/${conv.id}`} className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-[#2b6cb0] hover:underline dark:text-accent">Open in inbox <ExternalLink className="size-3" /></Link>
            </div>
            <div className="mt-2.5 space-y-1.5">
              {sorted.slice(-4).map((m) => (
                <div key={m.id} className={cn('flex', m.direction === 'outbound' && 'justify-end')}>
                  <div className={cn('max-w-[85%] rounded-2xl px-3 py-1.5 text-[13px] leading-snug', m.direction === 'inbound' ? 'rounded-bl-md bg-muted' : 'rounded-br-md bg-primary-soft')}>
                    {m.direction === 'outbound' && (
                      <span className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {m.sender_type === 'ai' ? <><Bot className="size-3" /> AI agent</> : <><UserRound className="size-3" /> {lookup(m.sender_id)?.full_name ?? 'Team'}</>}
                      </span>
                    )}
                    {m.body || (m.attachments.length ? `📎 ${m.attachments[0].name}` : '')}
                  </div>
                </div>
              ))}
              {sorted.length > 4 && <p className="text-center text-[11px] text-muted-foreground">+{sorted.length - 4} earlier messages</p>}
            </div>
          </div>
        ),
      })
    }
    for (const c of data.comments) {
      evs.push({
        id: `c-${c.id}`, kind: 'comment', at: c.created_at,
        node: (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <ChannelIcon type={c.channel_type} size={18} rounded="full" />
              <span className="text-sm font-semibold">{c.is_own ? 'You replied' : 'Commented'} on “{c.post_title}”</span>
              <StatusBadge status={c.sentiment} label={c.sentiment[0].toUpperCase() + c.sentiment.slice(1)} />
            </div>
            <p className="mt-1.5 text-sm text-muted-foreground">“{c.body}”</p>
          </div>
        ),
      })
    }
    for (const c of data.calls) {
      const Icon = c.direction === 'inbound' ? PhoneIncoming : PhoneOutgoing
      evs.push({
        id: `call-${c.id}`, kind: 'call', at: c.started_at,
        node: (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Icon className="size-4 text-muted-foreground" />
              <span className="text-sm font-semibold">{c.direction === 'inbound' ? 'Inbound' : 'Outbound'} call · {c.handled_by === 'ai' ? 'AI voice agent' : lookup(c.agent_user_id)?.full_name ?? 'Team'}</span>
              <span className="text-xs text-muted-foreground">{fmt.duration(c.duration_sec)}</span>
              {c.outcome && <Badge variant={c.outcome === 'booked' || c.outcome === 'qualified' ? 'success' : c.outcome === 'not_interested' || c.outcome === 'no_answer' ? 'muted' : 'info'}>{OUTCOME_LABEL[c.outcome]}</Badge>}
              {!c.outcome && <StatusBadge status={c.status} />}
            </div>
            {c.summary && <p className="mt-1.5 text-sm text-muted-foreground">{c.summary}</p>}
            <Link to="/voice" className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#2b6cb0] hover:underline dark:text-accent">View call log <ExternalLink className="size-3" /></Link>
          </div>
        ),
      })
    }
    const formById = new Map(data.forms.map((x) => [x.id, x]))
    for (const l of data.leads) {
      const form = formById.get(l.lead_form_id)
      evs.push({
        id: `l-${l.id}`, kind: 'lead', at: l.created_at,
        node: (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <FileText className="size-4 text-muted-foreground" />
              <span className="text-sm font-semibold">Submitted ad lead form “{form?.name ?? 'Lead form'}”</span>
              {l.routed.voice_call_id && <Badge variant="success">Speed-to-lead call</Badge>}
            </div>
            <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
              {Object.entries(l.data).slice(0, 6).map(([k, v]) => (
                <div key={k} className="flex gap-2"><dt className="capitalize text-muted-foreground">{k.replace(/_/g, ' ')}:</dt><dd className="font-medium">{v}</dd></div>
              ))}
            </dl>
          </div>
        ),
      })
    }
    for (const n of data.notes) {
      const author = lookup(n.author_id)
      evs.push({
        id: `n-${n.id}`, kind: 'note', at: n.created_at,
        node: (
          <div className="rounded-lg border border-note-border bg-note px-3 py-2">
            <p className="whitespace-pre-wrap text-sm">{n.body}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{author?.full_name ?? 'Team'} added a note</p>
          </div>
        ),
      })
    }
    for (const t of data.tasks) {
      evs.push({
        id: `t-${t.id}`, kind: 'task', at: t.created_at,
        node: (
          <div className="flex items-center gap-2 text-sm">
            {t.done ? <CheckCircle2 className="size-4 text-success" /> : <Circle className="size-4 text-muted-foreground" />}
            <span className={cn('font-medium', t.done && 'text-muted-foreground line-through')}>{t.title}</span>
            <span className="text-xs text-muted-foreground">· {lookup(t.assignee_id)?.full_name ?? 'Unassigned'}{t.due_at ? ` · due ${fmt.date(t.due_at, 'd MMM')}` : ''}</span>
          </div>
        ),
      })
    }
    return evs.sort((a, b) => b.at.localeCompare(a.at))
  }, [data, lookup])

  const counts = useMemo(() => events.reduce((acc, e) => ({ ...acc, [e.kind]: (acc[e.kind] ?? 0) + 1 }), {} as Record<Kind, number>), [events])
  const shown = events.filter((e) => filter === 'all' || e.kind === filter)

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-5 py-4">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold"><History className="size-4" /> Activity timeline</h2>
      </div>
      <div className="px-5 pt-4">
        <Composer contactId={contactId} />
        <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Filter timeline">
          <FilterChip active={filter === 'all'} onClick={() => setFilter('all')} label="All" count={events.length} />
          {(Object.keys(KIND_META) as Kind[]).map((k) => (
            <FilterChip key={k} active={filter === k} onClick={() => setFilter(k)} label={KIND_META[k].label} count={counts[k] ?? 0} />
          ))}
        </div>
      </div>
      <div className="p-5">
        {loading ? (
          <ListSkeleton rows={5} />
        ) : !shown.length ? (
          <EmptyState compact icon={History} title={filter === 'all' ? 'No activity yet' : `No ${KIND_META[filter as Kind].label.toLowerCase()} yet`} description="Messages, comments, calls, ad leads, notes and tasks for this contact appear here." />
        ) : (
          <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-border">
            <AnimatePresence initial={false}>
              {shown.slice(0, limit).map((e) => {
                const meta = KIND_META[e.kind]
                return (
                  <motion.li key={e.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="relative flex gap-3">
                    <span className={cn('relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full ring-4 ring-surface', meta.cls)}>
                      <meta.icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1 pt-0.5">
                      {e.node}
                      <Tooltip content={fmt.dateTime(e.at)}>
                        <time className="mt-1 inline-block text-[11px] text-muted-foreground">{fmt.relative(e.at)}</time>
                      </Tooltip>
                    </div>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ol>
        )}
        {shown.length > limit && (
          <div className="mt-4 text-center">
            <Button variant="outline" size="sm" onClick={() => setLimit((l) => l + 25)}>Show older activity ({shown.length - limit} more)</Button>
          </div>
        )}
      </div>
    </Card>
  )
}

function FilterChip({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count: number }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition', active ? 'border-foreground/70 bg-foreground text-background' : 'border-border hover:bg-muted')}
    >
      {label}
      <span className={cn('tabular-nums', active ? 'opacity-80' : 'text-muted-foreground')}>{count}</span>
    </button>
  )
}

function Composer({ contactId }: { contactId: string }) {
  const { can, user, members } = useWorkspace()
  const [mode, setMode] = useState<'note' | 'task'>('note')
  const [body, setBody] = useState('')
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const [assignee, setAssignee] = useState(user?.id ?? '')
  const addNote = useInsert('notes', { success: 'Note added' })
  const addTask = useInsert('tasks', { success: 'Task added' })
  const canEdit = can('contacts.edit')

  const save = () => {
    if (mode === 'note') {
      if (!body.trim()) return
      addNote.mutate({ contact_id: contactId, body: body.trim(), author_id: user?.id ?? null }, { onSuccess: () => setBody('') })
    } else {
      if (!title.trim()) return
      addTask.mutate(
        { contact_id: contactId, title: title.trim(), due_at: due ? new Date(`${due}T09:00:00`).toISOString() : null, done: false, assignee_id: assignee || null },
        { onSuccess: () => { setTitle(''); setDue('') } },
      )
    }
  }

  return (
    <div className="rounded-xl border border-border bg-surface-2/60 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <Segmented size="sm" value={mode} onChange={setMode} options={[{ value: 'note', label: 'Note', icon: <StickyNote /> }, { value: 'task', label: 'Task', icon: <ClipboardList /> }]} />
        {!canEdit && <span className="text-xs text-muted-foreground">{permissionHint('contacts.edit')}</span>}
      </div>
      {mode === 'note' ? (
        <Textarea
          aria-label="Note"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && save()}
          placeholder="Add an internal note — only your team can see it…"
          className="min-h-[72px] bg-surface"
          disabled={!canEdit}
        />
      ) : (
        <div className="grid gap-2 sm:grid-cols-[1fr_150px_170px]">
          <Input aria-label="Task title" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} placeholder="e.g. Call back about quote" disabled={!canEdit} />
          <Input aria-label="Due date" type="date" value={due} onChange={(e) => setDue(e.target.value)} disabled={!canEdit} />
          <Select aria-label="Assignee" value={assignee || 'none'} onValueChange={(v) => setAssignee(v === 'none' ? '' : v)} disabled={!canEdit} options={[{ value: 'none', label: 'Unassigned' }, ...members.filter((m) => m.role !== 'viewer').map((m) => ({ value: m.user_id, label: <span className="inline-flex items-center gap-2"><Avatar name={m.profile?.full_name ?? '?'} size={18} />{m.profile?.full_name}</span> }))]} />
        </div>
      )}
      <div className="mt-2 flex justify-end">
        <Button size="sm" onClick={save} disabled={!canEdit || (mode === 'note' ? !body.trim() : !title.trim())} loading={addNote.isPending || addTask.isPending}>
          {mode === 'note' ? 'Add note' : 'Add task'}
        </Button>
      </div>
    </div>
  )
}
