// /ads/leads — lead forms with routing settings, submissions with routed badges, and the lead simulator.

import { AnimatePresence, motion } from 'framer-motion'
import { Bot, ClipboardList, Inbox, PhoneCall, PhoneOutgoing, Sparkles, UserRound, Zap } from 'lucide-react'
import type * as React from 'react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import type { Contact, LeadForm, LeadSubmission } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useInvoke, useList, useUpdate } from '@/data/hooks'
import { DEMO_TOOLS } from '@/data/backend'
import { EmptyState, ErrorState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/overlays'
import { Badge, Card, CardDescription, CardHeader, CardTitle, Skeleton } from '@/components/ui/primitives'
import { Select, Switch } from '@/components/ui/form-controls'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt } from '@/lib/utils'
import { PlatformIcon } from './ui'

const fieldLabel = (f: string) => f.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

export function LeadForms() {
  const { can } = useWorkspace()
  const navigate = useNavigate()
  const forms = useList('lead_forms', { order: [{ column: 'created_at', ascending: true }] })
  const subs = useList('lead_submissions', { order: [{ column: 'created_at', ascending: false }] })
  const contacts = useList('contacts', undefined, { key: ['all'] })
  const conversations = useList('conversations', undefined, { key: ['all'] })
  const campaigns = useList('ad_campaigns')
  const aiAgents = useList('ai_agents')
  const voiceAgents = useList('voice_agents')
  const [formFilter, setFormFilter] = useState('all')
  const [flash, setFlash] = useState<string | null>(null)

  const simulate = useInvoke<{ submission: LeadSubmission; contact: Contact; routed: LeadSubmission['routed'] }>('simulate', {
    invalidate: ['lead_submissions', 'lead_forms', 'contacts', 'conversations', 'messages', 'calls', 'notifications'],
  })

  const runSimulation = () => simulate.mutate({ kind: 'lead' }, {
    onSuccess: (r) => {
      setFlash(r.submission.id)
      const steps = [
        r.routed.inbox && 'a high-priority conversation opened in the Inbox',
        r.routed.ai && 'the AI agent sent a greeting',
        r.routed.voice_call_id && 'the voice agent placed a speed-to-lead call',
      ].filter(Boolean) as string[]
      toast.success(`New ad lead: ${r.contact.name}`, {
        description: steps.length ? `Within seconds, ${steps.join(', ')}.` : 'Saved as a contact. No routing is switched on for this form.',
        action: r.routed.voice_call_id ? { label: 'View call', onClick: () => navigate(`/voice/calls/${r.routed.voice_call_id}`) } : { label: 'View contact', onClick: () => navigate(`/contacts/${r.contact.id}`) },
        duration: 7000,
      })
      setTimeout(() => setFlash(null), 3500)
    },
  })

  const contactById = useMemo(() => new Map((contacts.data ?? []).map((c) => [c.id, c])), [contacts.data])
  const formById = useMemo(() => new Map((forms.data ?? []).map((f) => [f.id, f])), [forms.data])
  const convFor = (contactId: string) => (conversations.data ?? []).filter((c) => c.contact_id === contactId).sort((a, b) => (a.tags.includes('ad-lead') ? -1 : 0) - (b.tags.includes('ad-lead') ? -1 : 0) || b.created_at.localeCompare(a.created_at))[0]
  const visibleSubs = (subs.data ?? []).filter((s) => formFilter === 'all' || s.lead_form_id === formFilter)

  if (forms.error) return <ErrorState error={forms.error} onRetry={() => forms.refetch()} />
  const canSim = can('simulate.run')

  return (
    <div className="space-y-6">
      <Card className="flex flex-col gap-4 overflow-hidden p-5 sm:flex-row sm:items-center">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-gradient text-dark shadow-soft"><Zap className="size-6" /></div>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">Speed-to-lead, end to end</div>
          <p className="text-sm text-muted-foreground">Each new lead becomes a contact, opens an Inbox conversation, gets an instant AI reply and — if switched on — a call from your voice agent.</p>
        </div>
        {!DEMO_TOOLS ? null : canSim ? (
          <Button variant="gradient" loading={simulate.isPending} onClick={runSimulation} disabled={!forms.data?.length}><Sparkles /> Simulate new ad lead</Button>
        ) : (
          <Tooltip content={permissionHint('simulate.run')}><span tabIndex={0}><Button variant="gradient" disabled><Sparkles /> Simulate new ad lead</Button></span></Tooltip>
        )}
      </Card>

      <div>
        <h2 className="mb-3 text-base font-semibold">Lead forms</h2>
        {forms.isLoading ? (
          <div className="grid gap-4 lg:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-72" />)}</div>
        ) : !forms.data?.length ? (
          <Card><EmptyState icon={ClipboardList} title="No lead forms yet" description="Lead forms are created on Meta, TikTok or LinkedIn and sync here automatically once an ad account is connected." action={<Button asChild><Link to="/ads/accounts">Manage ad accounts</Link></Button>} /></Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {forms.data.map((form, i) => (
              <motion.div key={form.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                <FormCard form={form} campaignName={campaigns.data?.find((c) => c.id === form.campaign_id)?.name} aiAgents={aiAgents.data ?? []} voiceAgents={voiceAgents.data ?? []} />
              </motion.div>
            ))}
          </div>
        )}
      </div>

      <Card>
        <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center">
          <div><CardTitle>Submissions</CardTitle><CardDescription>{visibleSubs.length} lead{visibleSubs.length === 1 ? '' : 's'} · newest first</CardDescription></div>
          <Select aria-label="Filter by form" className="w-full sm:w-64" value={formFilter} onValueChange={setFormFilter} options={[{ value: 'all', label: 'All forms' }, ...(forms.data ?? []).map((f) => ({ value: f.id, label: f.name }))]} />
        </CardHeader>
        {subs.isLoading ? <div className="space-y-2 px-5 pb-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div> : !visibleSubs.length ? (
          <EmptyState compact icon={UserRound} title="No submissions yet" description="New leads from your forms appear here in real time." action={DEMO_TOOLS && canSim ? <Button size="sm" variant="outline" onClick={runSimulation}><Sparkles /> Simulate a lead</Button> : undefined} />
        ) : (
          <div className="overflow-x-auto px-2 pb-3">
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr className="border-b border-border/60 text-xs text-muted-foreground">
                <th className="px-3 py-2 text-left font-semibold">Lead</th><th className="px-3 py-2 text-left font-semibold">Form</th>
                <th className="px-3 py-2 text-left font-semibold">Answers</th><th className="px-3 py-2 text-left font-semibold">Routed to</th><th className="px-3 py-2 text-right font-semibold">Received</th>
              </tr></thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {visibleSubs.slice(0, 50).map((s) => {
                    const contact = contactById.get(s.contact_id)
                    const form = formById.get(s.lead_form_id)
                    const conv = s.routed.inbox ? convFor(s.contact_id) : undefined
                    const extra = Object.entries(s.data).filter(([k]) => !['full_name', 'email', 'phone'].includes(k))
                    return (
                      <motion.tr key={s.id} layout initial={{ opacity: 0, backgroundColor: 'rgba(245,119,34,0.18)' }} animate={{ opacity: 1, backgroundColor: flash === s.id ? 'rgba(245,119,34,0.14)' : 'rgba(0,0,0,0)' }} transition={{ duration: 0.6 }} className="border-b border-border/40 last:border-0">
                        <td className="px-3 py-2.5">
                          <Link to={`/contacts/${s.contact_id}`} className="font-medium text-[#2b6cb0] hover:underline dark:text-accent">{contact?.name ?? s.data.full_name ?? 'Unknown'}</Link>
                          <div className="text-xs text-muted-foreground">{s.data.email || s.data.phone || '—'}</div>
                        </td>
                        <td className="px-3 py-2.5"><span className="inline-flex items-center gap-2">{form && <PlatformIcon platform={form.platform} size={18} />}<span className="max-w-48 truncate">{form?.name ?? '—'}</span></span></td>
                        <td className="px-3 py-2.5 text-xs text-muted-foreground">{extra.length ? extra.map(([k, v]) => <div key={k}><span className="text-foreground">{fieldLabel(k)}:</span> {v}</div>) : '—'}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            {s.routed.inbox && (conv ? <Link to={`/inbox/${conv.id}`}><Badge variant="info" className="hover:brightness-95"><Inbox /> Inbox</Badge></Link> : <Badge variant="info"><Inbox /> Inbox</Badge>)}
                            {s.routed.ai && <Badge variant="primary"><Bot /> AI greeted</Badge>}
                            {s.routed.voice_call_id && <Link to={`/voice/calls/${s.routed.voice_call_id}`}><Badge variant="success" className="hover:brightness-95"><PhoneOutgoing /> Speed-to-lead call</Badge></Link>}
                            {!s.routed.inbox && !s.routed.ai && !s.routed.voice_call_id && <Badge variant="muted">Contact only</Badge>}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right text-xs text-muted-foreground" title={fmt.dateTime(s.created_at)}>{fmt.relative(s.created_at)}</td>
                      </motion.tr>
                    )
                  })}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

function FormCard({ form, campaignName, aiAgents, voiceAgents }: { form: LeadForm; campaignName?: string; aiAgents: { id: string; name: string }[]; voiceAgents: { id: string; name: string }[] }) {
  const { can } = useWorkspace()
  const update = useUpdate('lead_forms', { success: 'Routing saved' })
  const canEdit = can('ads.manage')
  const r = form.routing
  const save = (patch: Partial<LeadForm['routing']>) => update.mutate({ id: form.id, patch: { routing: { ...r, ...patch } } })
  const hasPhone = form.fields.includes('phone')
  const row = (icon: React.ReactNode, title: string, desc: string, control: React.ReactNode) => (
    <div className="flex items-center gap-3 py-2.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground [&_svg]:size-4">{icon}</span>
      <div className="min-w-0 flex-1"><div className="text-sm font-medium">{title}</div><div className="text-xs text-muted-foreground">{desc}</div></div>
      {control}
    </div>
  )
  const gate = (el: React.ReactNode) => (canEdit ? el : <Tooltip content={permissionHint('ads.manage')}><span tabIndex={0}>{el}</span></Tooltip>)
  return (
    <Card className="h-full p-5">
      <div className="flex items-start gap-3">
        <PlatformIcon platform={form.platform} size={36} />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{form.name}</div>
          <div className="text-xs text-muted-foreground">
            {campaignName ? <Link to={`/ads/campaigns/${form.campaign_id}`} className="text-[#2b6cb0] hover:underline dark:text-accent">{campaignName}</Link> : 'Not linked to a campaign'}
          </div>
        </div>
        <div className="text-right"><div className="text-xl font-bold tabular-nums">{fmt.number(form.leads_count)}</div><div className="text-[11px] text-muted-foreground">leads</div></div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">{form.fields.map((f) => <Badge key={f} variant="outline">{fieldLabel(f)}</Badge>)}</div>
      <div className="mt-4 divide-y divide-border/60 border-t border-border/60">
        {row(<Inbox />, 'Send to Inbox', 'Open a high-priority conversation for every lead', gate(<Switch aria-label="Send to Inbox" checked={r.inbox} disabled={!canEdit} onCheckedChange={(v) => save({ inbox: v, ...(v ? {} : { ai_agent_id: null }) })} />))}
        {row(<Bot />, 'AI agent reply', r.inbox ? 'Greets and qualifies the lead instantly' : 'Requires “Send to Inbox”', gate(
          <Select aria-label="AI agent" className="w-40" disabled={!canEdit || !r.inbox} value={r.ai_agent_id ?? 'none'} onValueChange={(v) => save({ ai_agent_id: v === 'none' ? null : v })} options={[{ value: 'none', label: 'No AI reply' }, ...aiAgents.map((a) => ({ value: a.id, label: a.name }))]} />,
        ))}
        {row(<PhoneCall />, 'Voice agent', 'Which voice agent calls the lead', gate(
          <Select aria-label="Voice agent" className="w-40" disabled={!canEdit} value={r.voice_agent_id ?? 'none'} onValueChange={(v) => save({ voice_agent_id: v === 'none' ? null : v, ...(v === 'none' ? { speed_to_lead: false } : {}) })} options={[{ value: 'none', label: 'None' }, ...voiceAgents.map((a) => ({ value: a.id, label: a.name }))]} />,
        ))}
        {row(<Zap />, 'Speed-to-lead call', !hasPhone ? 'This form doesn’t collect a phone number' : !r.voice_agent_id ? 'Choose a voice agent first' : 'Call within 60 seconds of submission', (() => {
          const reason = !canEdit ? permissionHint('ads.manage') : !hasPhone ? 'Add a phone field to the form on the ad platform' : !r.voice_agent_id ? 'Choose a voice agent first' : null
          const sw = <Switch aria-label="Speed-to-lead call" checked={r.speed_to_lead} disabled={!!reason} onCheckedChange={(v) => save({ speed_to_lead: v })} />
          return reason ? <Tooltip content={reason}><span tabIndex={0}>{sw}</span></Tooltip> : sw
        })())}
      </div>
      <div className={cn('mt-3 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground')}>
        Lead flow: Contact{r.inbox ? ' → Inbox' : ''}{r.inbox && r.ai_agent_id ? ' → AI reply' : ''}{r.speed_to_lead && r.voice_agent_id ? ' → Speed-to-lead call' : ''}
      </div>
    </Card>
  )
}
