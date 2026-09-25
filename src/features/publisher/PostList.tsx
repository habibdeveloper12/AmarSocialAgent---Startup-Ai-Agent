// Post rows used by the list page and the calendar's list view. Shows inline approval and retry actions.

import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Check, FileText, MessageSquareWarning, Plus, Repeat, RotateCcw, Send } from 'lucide-react'
import { isToday, isTomorrow, isYesterday } from 'date-fns'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CHANNELS } from '@shared/channels.ts'
import type { Post } from '@shared/types.ts'
import { ChannelIcon } from '@/components/channel'
import { EmptyState, ListSkeleton, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter, Tooltip } from '@/components/ui/overlays'
import { Card, Textarea } from '@/components/ui/primitives'
import { useMemberLookup } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { fmt } from '@/lib/utils'
import type { PostActions } from './actions'
import { POST_TYPE_LABEL, dayKey, type PublisherData } from './lib'
import { ChannelStack } from './parts'

function dayLabel(key: string) {
  const d = new Date(`${key}T12:00:00`)
  if (isToday(d)) return 'Today'
  if (isTomorrow(d)) return 'Tomorrow'
  if (isYesterday(d)) return 'Yesterday'
  return fmt.date(d.toISOString(), 'EEEE d MMMM')
}

export function PostList({ posts, data, actions, openPost, groupByDay, loading, emptyTitle, emptyDescription }: {
  posts: Post[]
  data: PublisherData
  actions: PostActions
  openPost: (id: string) => void
  groupByDay?: boolean
  loading?: boolean
  emptyTitle?: string
  emptyDescription?: string
}) {
  const navigate = useNavigate()
  const [changesFor, setChangesFor] = useState<Post | null>(null)

  const groups = useMemo(() => {
    if (!groupByDay) return [{ key: 'all', label: '', posts }]
    const sorted = [...posts].sort((a, b) => (a.scheduled_at ?? '9999').localeCompare(b.scheduled_at ?? '9999'))
    const map = new Map<string, Post[]>()
    for (const p of sorted) {
      const k = p.scheduled_at ? dayKey(p.scheduled_at) : 'unscheduled'
      map.set(k, [...(map.get(k) ?? []), p])
    }
    // Upcoming first (today onwards), then past, then unscheduled.
    const today = dayKey(new Date())
    const keys = [...map.keys()]
    const future = keys.filter((k) => k !== 'unscheduled' && k >= today)
    const past = keys.filter((k) => k !== 'unscheduled' && k < today).reverse()
    const ordered = [...future, ...past, ...(map.has('unscheduled') ? ['unscheduled'] : [])]
    return ordered.map((k) => ({ key: k, label: k === 'unscheduled' ? 'Unscheduled drafts' : dayLabel(k), posts: map.get(k)! }))
  }, [posts, groupByDay])

  if (loading || data.isLoading) return <Card className="p-5"><ListSkeleton rows={6} /></Card>
  if (!posts.length) {
    return (
      <Card>
        <EmptyState
          icon={FileText}
          title={emptyTitle ?? 'No posts here yet'}
          description={emptyDescription ?? 'Write once, customise per channel and schedule it for the best time.'}
          action={<Button disabled={!actions.canDraft} onClick={() => navigate('/publisher/compose')}><Plus /> Create a post</Button>}
        />
      </Card>
    )
  }

  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <section key={g.key}>
          {g.label && (
            <h3 className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-muted-foreground">
              {g.label}
              {g.key === dayKey(new Date()) && <span className="rounded-full bg-primary px-1.5 text-[10px] font-bold uppercase text-dark">Now</span>}
              <span className="h-px flex-1 bg-border" />
            </h3>
          )}
          <div className="space-y-2">
            <AnimatePresence initial={false}>
              {g.posts.map((p, i) => (
                <motion.div key={p.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: { delay: Math.min(i, 8) * 0.025 } }} exit={{ opacity: 0, height: 0 }}>
                  <PostRow post={p} data={data} actions={actions} openPost={openPost} onRequestChanges={() => setChangesFor(p)} />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </section>
      ))}
      <RequestChangesDialog post={changesFor} onClose={() => setChangesFor(null)} actions={actions} />
    </div>
  )
}

function PostRow({ post, data, actions, openPost, onRequestChanges }: { post: Post; data: PublisherData; actions: PostActions; openPost: (id: string) => void; onRequestChanges: () => void }) {
  const member = useMemberLookup()
  const targets = data.targetsByPost.get(post.id) ?? []
  const thumb = post.media_ids[0] ? data.mediaById.get(post.media_ids[0]) : undefined
  const failed = targets.filter((t) => t.status === 'failed' || (t.status !== 'published' && t.error))
  const author = member(post.created_by)
  const colour = targets[0] ? CHANNELS[targets[0].channel_type].colour : 'var(--border)'
  const busy = actions.busy
  const approveHint = actions.canApprove ? null : permissionHint('publisher.approve')

  return (
    <Card className="overflow-hidden transition hover:shadow-lift" style={{ borderLeft: `3px solid ${colour}` }}>
      <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start">
        <button onClick={() => openPost(post.id)} className="flex min-w-0 flex-1 items-start gap-3 text-left focus-visible:outline-2 focus-visible:outline-ring">
          {thumb ? <img src={thumb.url} alt="" className="size-16 shrink-0 rounded-lg object-cover" /> : (
            <span className="flex size-16 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><FileText className="size-5" /></span>
          )}
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <StatusBadge status={post.status} />
              <span className="text-xs text-muted-foreground">{POST_TYPE_LABEL[post.post_type]}</span>
              {post.recurrence !== 'none' && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Repeat className="size-3" />Repeats {post.recurrence}</span>}
            </span>
            <span className="mt-1 line-clamp-2 block text-sm leading-snug">{post.body || <em className="text-muted-foreground">No caption</em>}</span>
            <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <ChannelStack targets={targets} channelById={data.channelById} size={18} max={5} />
              <span>{post.status === 'published' ? `Published ${fmt.dateTime(post.published_at)}` : post.scheduled_at ? fmt.dateTime(post.scheduled_at) : 'Not scheduled'}</span>
              {author && <span className="inline-flex items-center gap-1"><Avatar name={author.full_name} src={author.avatar_url} size={16} />{author.full_name}</span>}
            </span>
            {post.approval_note && post.status === 'draft' && (
              <span className="mt-2 flex items-start gap-1.5 rounded-lg bg-warning-soft px-2 py-1.5 text-xs"><MessageSquareWarning className="mt-px size-3.5 shrink-0" /><span><b>Changes requested:</b> {post.approval_note}</span></span>
            )}
          </span>
        </button>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
          {post.status === 'pending_approval' && (
            <>
              <Tooltip content={approveHint}><span><Button size="sm" disabled={!actions.canApprove} loading={busy === `approve-${post.id}`} onClick={() => actions.approve(post, targets)}><Check /> Approve</Button></span></Tooltip>
              <Tooltip content={approveHint}><span><Button size="sm" variant="outline" disabled={!actions.canApprove} onClick={onRequestChanges}>Request changes</Button></span></Tooltip>
            </>
          )}
          {post.status === 'failed' && (
            <Button size="sm" variant="outline" disabled={!actions.canDraft} loading={busy === `retry-${post.id}`} onClick={() => actions.retry(post, targets)}><RotateCcw /> Retry</Button>
          )}
          {post.status === 'approved' && (
            <Tooltip content={approveHint}><span><Button size="sm" variant="soft" disabled={!actions.canApprove} loading={busy === `publish-${post.id}`} onClick={() => actions.publishNow(post)}><Send /> Publish now</Button></span></Tooltip>
          )}
        </div>
      </div>
      {failed.length > 0 && (
        <div className="space-y-1 border-t border-danger/20 bg-danger-soft/60 px-3 py-2">
          {failed.map((t) => (
            <div key={t.id} className="flex items-start gap-2 text-xs">
              <ChannelIcon type={t.channel_type} size={16} rounded="full" className="mt-px" />
              <AlertTriangle className="mt-px size-3.5 shrink-0 text-danger" />
              <span className="min-w-0 flex-1"><b>{data.channelById.get(t.channel_id)?.name ?? CHANNELS[t.channel_type].shortLabel}:</b> {t.error ?? 'Unknown error'} <span className="text-muted-foreground">· {t.attempts} attempt{t.attempts === 1 ? '' : 's'}</span></span>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

export function RequestChangesDialog({ post, onClose, actions }: { post: Post | null; onClose: () => void; actions: PostActions }) {
  const [note, setNote] = useState('')
  return (
    <Dialog open={!!post} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Request changes" description="The post goes back to draft and the author sees your note." size="sm">
        <DialogBody>
          <Textarea autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Please swap the hero image and soften the pricing claim." aria-label="Note for the author" />
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button disabled={!note.trim()} loading={!!post && actions.busy === `changes-${post.id}`} onClick={async () => { if (post) await actions.requestChanges(post, note); setNote(''); onClose() }}>Send back</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}


