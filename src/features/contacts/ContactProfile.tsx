import { motion } from 'framer-motion'
import { ArrowLeft, Flame, GitMerge, Mail, MessageSquare, MoreHorizontal, Phone, PhoneOff, Trash2, UserX } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { f } from '@shared/db.ts'
import { useWorkspace } from '@/app/session'
import { ChannelIcon } from '@/components/channel'
import { EmptyState, ErrorState, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/form-controls'
import { Dialog, DialogContent, DialogFooter, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Tooltip } from '@/components/ui/overlays'
import { Card, Skeleton } from '@/components/ui/primitives'
import { useList, useRemove, useRow } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { cn } from '@/lib/utils'
import { DealDialog } from './DealDialog'
import { findDuplicates, scoreTone, useContacts } from './lib'
import { MergeDialog } from './MergeDialog'
import { ChannelsPanel, CrmPanel, DealsPanel, DetailsPanel, PropertiesPanel, QualificationPanel, TagsPanel, TasksPanel } from './ProfilePanels'
import { Timeline } from './Timeline'

export function ContactProfile() {
  const { contactId = '' } = useParams()
  const navigate = useNavigate()
  const { can } = useWorkspace()
  const contactQ = useRow('contacts', contactId)
  const byContact = { filters: [f.eq('contact_id', contactId)] }
  const identities = useList('contact_identities', byContact)
  const conversations = useList('conversations', { ...byContact, order: [{ column: 'last_message_at', ascending: false }] })
  const convIds = (conversations.data ?? []).map((c) => c.id)
  const messages = useList('messages', { filters: [f.in('conversation_id', convIds)], order: [{ column: 'created_at' }] }, { enabled: convIds.length > 0, key: ['contact', contactId, convIds.join()] })
  const comments = useList('comments', byContact)
  const calls = useList('calls', byContact)
  const leads = useList('lead_submissions', byContact)
  const forms = useList('lead_forms')
  const notes = useList('notes', byContact)
  const tasks = useList('tasks', byContact)
  const deals = useList('deals', byContact)
  const pipelines = useList('pipelines', { order: [{ column: 'created_at' }] })
  const channels = useList('channels')
  const tags = useList('tags', { order: [{ column: 'name' }] })
  const properties = useList('contact_properties', { order: [{ column: 'created_at' }] })
  const allContacts = useContacts()
  const remove = useRemove('contacts', { success: 'Contact deleted' })

  const [mergeOpen, setMergeOpen] = useState(false)
  const [dealOpen, setDealOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const contact = contactQ.data
  const dupGroup = useMemo(() => (contact ? findDuplicates(allContacts.data ?? []).find((g) => g.contacts.some((c) => c.id === contact.id)) : undefined), [allContacts.data, contact])
  const mergedInto = contact?.merged_into ? (allContacts.data ?? []).find((c) => c.id === contact.merged_into) : undefined
  const latestConv = conversations.data?.[0]
  const pipeline = pipelines.data?.[0]

  if (contactQ.isLoading) return <ProfileSkeleton />
  if (contactQ.isError) return <ErrorState error={contactQ.error} onRetry={() => contactQ.refetch()} />
  if (!contact) {
    return (
      <Card>
        <EmptyState icon={UserX} title="Contact not found" description="It may have been deleted, merged, or belong to another workspace." action={<Button asChild><Link to="/contacts">Back to contacts</Link></Button>} />
      </Card>
    )
  }

  const tone = scoreTone(contact.lead_score)
  const timelineLoading = conversations.isLoading || (convIds.length > 0 && messages.isLoading) || comments.isLoading || calls.isLoading || notes.isLoading || tasks.isLoading || leads.isLoading
  const channelTypes = [...new Set((identities.data ?? []).map((i) => i.channel_type))]
  const callBlocked = !contact.phone ? 'No phone number on file' : contact.do_not_call ? 'This contact is on the do-not-call list' : !can('voice.call') ? permissionHint('voice.call') : undefined

  return (
    <>
      <Link to="/contacts" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> All contacts
      </Link>

      {contact.merged_into && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-warning/40 bg-warning-soft px-4 py-3 text-sm">
          <GitMerge className="size-4" />
          This contact was merged{mergedInto ? <> into <Link className="font-semibold text-[#2b6cb0] hover:underline dark:text-accent" to={`/contacts/${mergedInto.id}`}>{mergedInto.name}</Link></> : ''}. Its history now lives on the primary profile.
        </div>
      )}

      {/* Header */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="relative mb-5 overflow-hidden p-5">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-r from-primary-soft via-accent-soft/60 to-transparent" />
          <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <Avatar name={contact.name} src={contact.avatar_url} size={68} ring />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-2xl font-bold tracking-tight">{contact.name}</h1>
                  <StatusBadge status={contact.lead_status} />
                  <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums', tone.cls)}>
                    {contact.lead_score >= 70 && <Flame className="size-3" />} Score {contact.lead_score} · {tone.label}
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-muted-foreground">{[contact.company, contact.city].filter(Boolean).join(' · ') || 'No company or location'}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  {contact.email && <span className="inline-flex items-center gap-1.5 text-muted-foreground"><Mail className="size-3.5" />{contact.email}</span>}
                  {contact.phone && <span className="inline-flex items-center gap-1.5 tabular-nums text-muted-foreground"><Phone className="size-3.5" />{contact.phone}</span>}
                  {channelTypes.length > 0 && <span className="flex -space-x-1">{channelTypes.map((t) => <span key={t} className="rounded-full ring-2 ring-surface"><ChannelIcon type={t} size={20} rounded="full" /></span>)}</span>}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Tooltip content={latestConv ? undefined : 'No conversations with this contact yet'}>
                <span><Button onClick={() => latestConv && navigate(`/inbox/${latestConv.id}`)} disabled={!latestConv}><MessageSquare /> Message</Button></span>
              </Tooltip>
              <Tooltip content={callBlocked}>
                <span><Button variant="outline" onClick={() => navigate('/voice')} disabled={!!callBlocked}>{contact.do_not_call ? <PhoneOff /> : <Phone />} Call</Button></span>
              </Tooltip>
              {dupGroup && (
                <Tooltip content={can('contacts.delete') ? `${dupGroup.contacts.length - 1} possible duplicate${dupGroup.contacts.length > 2 ? 's' : ''}` : permissionHint('contacts.delete')}>
                  <span><Button variant="soft" onClick={() => setMergeOpen(true)} disabled={!can('contacts.delete')}><GitMerge /> Merge duplicate</Button></span>
                </Tooltip>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="More actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem onSelect={() => setDealOpen(true)} disabled={!can('contacts.edit')}>Add deal</DropdownMenuItem>
                  <DropdownMenuItem asChild><Link to="/contacts/duplicates">Find duplicates</Link></DropdownMenuItem>
                  <DropdownMenuItem destructive disabled={!can('contacts.delete')} onSelect={() => setConfirmDelete(true)}><Trash2 /> Delete contact</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </Card>
      </motion.div>

      <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <DetailsPanel contact={contact} />
          <ChannelsPanel identities={identities.data ?? []} channels={channels.data ?? []} loading={identities.isLoading} />
          <TagsPanel contact={contact} tags={tags.data ?? []} />
          <PropertiesPanel contact={contact} properties={properties.data ?? []} loading={properties.isLoading} />
        </div>
        <div className="min-w-0 lg:row-span-2 xl:row-span-1">
          <Timeline
            contactId={contact.id}
            loading={timelineLoading}
            data={{
              conversations: conversations.data ?? [], messages: messages.data ?? [], comments: comments.data ?? [], calls: calls.data ?? [],
              leads: leads.data ?? [], forms: forms.data ?? [], notes: notes.data ?? [], tasks: tasks.data ?? [],
            }}
          />
        </div>
        <div className="space-y-4">
          <TasksPanel tasks={tasks.data ?? []} loading={tasks.isLoading} />
          <DealsPanel deals={deals.data ?? []} pipeline={pipeline} onAdd={() => setDealOpen(true)} loading={deals.isLoading} />
          <QualificationPanel contact={contact} />
          <CrmPanel contact={contact} />
        </div>
      </div>

      {dupGroup && <MergeDialog contacts={dupGroup.contacts} open={mergeOpen} onOpenChange={setMergeOpen} onMerged={(pid) => pid !== contact.id && navigate(`/contacts/${pid}`)} />}
      <DealDialog open={dealOpen} onOpenChange={setDealOpen} pipeline={pipeline} contacts={[contact]} contactId={contact.id} />
      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent size="sm" title={`Delete ${contact.name}?`} description="The profile, tags and custom properties will be removed. This can’t be undone.">
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>Cancel</Button>
            <Button variant="destructive" loading={remove.isPending} onClick={() => remove.mutate(contact.id, { onSuccess: () => navigate('/contacts') })}><Trash2 /> Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

function ProfileSkeleton() {
  return (
    <div>
      <Skeleton className="mb-4 h-4 w-28" />
      <Card className="mb-5 flex items-center gap-4 p-5">
        <Skeleton className="size-16 rounded-full" />
        <div className="flex-1 space-y-2"><Skeleton className="h-6 w-56" /><Skeleton className="h-4 w-40" /><Skeleton className="h-4 w-72" /></div>
        <Skeleton className="hidden h-10 w-64 md:block" />
      </Card>
      <div className="grid gap-5 lg:grid-cols-[320px_1fr] xl:grid-cols-[320px_1fr_320px]">
        <div className="space-y-4"><Skeleton className="h-72 w-full" /><Skeleton className="h-32 w-full" /></div>
        <Skeleton className="h-[520px] w-full" />
        <div className="hidden space-y-4 xl:block"><Skeleton className="h-40 w-full" /><Skeleton className="h-40 w-full" /></div>
      </div>
    </div>
  )
}
