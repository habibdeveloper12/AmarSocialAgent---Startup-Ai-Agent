import { Delete, Phone, PhoneOff, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { f } from '@shared/db.ts'
import type { Contact } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { EmptyState, ListSkeleton } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/form-controls'
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from '@/components/ui/overlays'
import { Badge, Card, CardDescription, CardHeader, CardTitle, Input } from '@/components/ui/primitives'
import { useInvoke, useList } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt } from '@/lib/utils'
import { useContacts } from '../hooks'
import { ineligibleReason } from '../lib'
import { VoiceShell } from '../VoiceShell'
import { ActiveCall } from './ActiveCall'

const KEYS: [string, string][] = [['1', ''], ['2', 'ABC'], ['3', 'DEF'], ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'], ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'], ['*', ''], ['0', '+'], ['#', '']]
const digits = (s: string) => s.replace(/[^\d+]/g, '')

export interface LiveSession {
  to: string
  from: string
  contact: Contact | undefined
  sid: string
  startedAt: number
}

export function Softphone() {
  const { can, user } = useWorkspace()
  const [params] = useSearchParams()
  const numbers = useList('phone_numbers', { order: [{ column: 'created_at', ascending: true }] })
  const contacts = useContacts()
  const recent = useList('calls', { filters: [f.eq('use_case', 'manual')], order: [{ column: 'started_at', ascending: false }], limit: 8 })
  const dial = useInvoke<{ call_sid: string }>('voice')
  const [to, setTo] = useState(params.get('to') ?? '')
  const [from, setFrom] = useState('')
  const [q, setQ] = useState('')
  const [pickOpen, setPickOpen] = useState(false)
  const [session, setSession] = useState<LiveSession | null>(null)
  const canCall = can('voice.call')
  const fromNumber = from || numbers.data?.find((n) => n.capabilities.voice)?.number || ''

  const contact = useMemo(() => {
    const byParam = contacts.get(params.get('contact'))
    if (byParam && digits(byParam.phone ?? '') === digits(to)) return byParam
    return digits(to).length >= 8 ? contacts.data?.find((c) => digits(c.phone ?? '') === digits(to)) : undefined
  }, [contacts, params, to])
  const blocked = contact ? ineligibleReason(contact, []) === 'Do not call' : false
  const matches = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (contacts.data ?? []).filter((c) => c.phone && (!term || `${c.name} ${c.phone}`.toLowerCase().includes(term))).slice(0, 8)
  }, [contacts.data, q])

  const press = (k: string) => setTo((v) => (v + k).slice(0, 20))
  const start = () => {
    if (!to || blocked) return
    dial.mutate({ action: 'dial', from: fromNumber, to }, {
      onSuccess: (r) => setSession({ to, from: fromNumber, contact, sid: r.call_sid, startedAt: Date.now() }),
    })
  }

  const callBtnHint = !canCall ? permissionHint('voice.call') : blocked ? `${contact?.name} is on the do-not-call list` : !to ? 'Enter a number to call' : null

  return (
    <VoiceShell title="Softphone" description="Call contacts from your browser. Calls are recorded and logged with your notes." actions={<Badge variant={canCall ? 'success' : 'muted'}>{canCall ? 'Ready to call' : 'View only'}</Badge>}>
      <div className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
        <Card className="p-5">
          {session ? (
            <ActiveCall session={session} userId={user?.id ?? null} onEnded={() => { setSession(null); setTo('') }} />
          ) : (
            <div className="space-y-4">
              <Select value={fromNumber} onValueChange={setFrom} placeholder="No numbers yet" options={(numbers.data ?? []).filter((n) => n.capabilities.voice).map((n) => ({ value: n.number, label: `${n.friendly_name} · ${n.number}` }))} aria-label="Call from" disabled={!numbers.data?.length} />
              <div className="relative">
                <Input
                  value={to}
                  onChange={(e) => setTo(e.target.value.replace(/[^\d+*#\s]/g, ''))}
                  onKeyDown={(e) => { if (e.key === 'Enter') start() }}
                  placeholder="+61 4…"
                  inputMode="tel"
                  aria-label="Number to call"
                  className="h-14 pr-12 text-center text-xl font-semibold tabular-nums"
                />
                {to && <Button variant="ghost" size="icon-sm" className="absolute right-2 top-1/2 -translate-y-1/2" aria-label="Delete last digit" onClick={() => setTo((v) => v.slice(0, -1))}><Delete /></Button>}
              </div>
              <div className="flex min-h-6 items-center justify-center gap-2 text-sm">
                {contact ? (
                  <>
                    <span className="font-medium">{contact.name}</span>
                    {contact.do_not_call && <Badge variant="danger">Do not call</Badge>}
                  </>
                ) : (
                  <Popover open={pickOpen} onOpenChange={setPickOpen}>
                    <PopoverTrigger asChild>
                      <button type="button" className="inline-flex items-center gap-1.5 text-sm text-[#2b6cb0] hover:underline dark:text-accent"><Search className="size-3.5" />Find a contact</button>
                    </PopoverTrigger>
                    <PopoverContent align="center" className="w-80">
                      <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or number" aria-label="Search contacts" />
                      <ul className="mt-2 max-h-64 overflow-y-auto">
                        {matches.map((c) => (
                          <li key={c.id}>
                            <button type="button" onClick={() => { setTo(c.phone ?? ''); setPickOpen(false) }} className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted">
                              <span className="truncate">{c.name}</span>
                              <span className={cn('shrink-0 text-xs tabular-nums', c.do_not_call ? 'text-danger' : 'text-muted-foreground')}>{c.do_not_call ? 'Do not call' : c.phone}</span>
                            </button>
                          </li>
                        ))}
                        {!matches.length && <li className="px-2 py-3 text-center text-xs text-muted-foreground">No contacts found</li>}
                      </ul>
                    </PopoverContent>
                  </Popover>
                )}
              </div>
              <div className="mx-auto grid max-w-[280px] grid-cols-3 gap-3">
                {KEYS.map(([k, sub]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => press(k)}
                    aria-label={`Dial ${k}`}
                    className="flex aspect-square flex-col items-center justify-center rounded-full bg-muted text-xl font-semibold transition hover:bg-muted/70 active:scale-95 focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {k}
                    <span className="h-3 text-[9px] font-medium tracking-widest text-muted-foreground">{sub}</span>
                  </button>
                ))}
              </div>
              <Tooltip content={callBtnHint}>
                <span className="flex justify-center">
                  <Button variant="gradient" size="lg" className="h-14 w-full max-w-[280px] rounded-full text-base" disabled={!canCall || !to || blocked || !fromNumber} loading={dial.isPending} onClick={start}>
                    <Phone />Call
                  </Button>
                </span>
              </Tooltip>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader><div><CardTitle>Your recent calls</CardTitle><CardDescription>Manual calls from the softphone, with notes.</CardDescription></div></CardHeader>
          <div className="px-5 pb-5">
            {recent.isLoading ? (
              <ListSkeleton rows={4} />
            ) : !recent.data?.length ? (
              <EmptyState compact icon={PhoneOff} title="No softphone calls yet" description="Dial a number or pick a contact to make your first call." action={<Button size="sm" variant="outline" onClick={() => setPickOpen(true)} disabled={!!session}>Find a contact</Button>} />
            ) : (
              <ul className="divide-y divide-border/70">
                {recent.data.map((c) => (
                  <li key={c.id} className="flex items-start gap-3 py-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted"><Phone className="size-4" aria-hidden /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">{contacts.nameOf(c.contact_id) === 'Unknown caller' ? c.to_number : contacts.nameOf(c.contact_id)}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">{fmt.relative(c.started_at)}</span>
                      </div>
                      <div className="text-xs text-muted-foreground">{fmt.duration(c.duration_sec)} · {fmt.currency(c.cost, 'AUD', 2)}</div>
                      {c.notes && <p className="mt-1 line-clamp-2 rounded-lg bg-note px-2 py-1 text-xs">{c.notes}</p>}
                    </div>
                    <Button variant="ghost" size="icon-sm" aria-label={`Call ${c.to_number} again`} disabled={!canCall || !!session} onClick={() => setTo(c.to_number)}><Phone /></Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </VoiceShell>
  )
}
