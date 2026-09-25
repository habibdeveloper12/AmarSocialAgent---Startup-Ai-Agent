// Post detail drawer: per-channel preview, status timeline, metrics, workflow actions.

import { motion } from 'framer-motion'
import { AlertTriangle, CalendarClock, Check, Copy, Eye, Heart, MessageCircle, MessageSquareWarning, MousePointerClick, Pencil, RotateCcw, Send, Share2, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CHANNELS } from '@shared/channels.ts'
import type { Post, PostTarget } from '@shared/types.ts'
import { ChannelIcon } from '@/components/channel'
import { StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, Sheet, SheetContent, Tooltip } from '@/components/ui/overlays'
import { Badge } from '@/components/ui/primitives'
import { useMemberLookup } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt, sum } from '@/lib/utils'
import type { PostActions } from './actions'
import { EDITABLE, POST_TYPE_LABEL, bodyFor, type PublisherData } from './lib'
import { PlatformPreview } from './PlatformPreview'
import { RequestChangesDialog } from './PostList'

export function PostDetailSheet({ postId, onOpenChange, data, actions }: { postId: string | null; onOpenChange: (open: boolean) => void; data: PublisherData; actions: PostActions }) {
  const post = data.posts.find((p) => p.id === postId) ?? null
  return (
    <Sheet open={!!postId} onOpenChange={onOpenChange}>
      <SheetContent
        width="sm:max-w-xl"
        title={post ? <span className="flex items-center gap-2">Post details <StatusBadge status={post.status} /></span> : 'Post'}
        description={post ? `${POST_TYPE_LABEL[post.post_type]}${post.scheduled_at ? ` · ${fmt.dateTime(post.scheduled_at)}` : ' · Not scheduled'}` : undefined}
      >
        {post ? <Body post={post} targets={data.targetsByPost.get(post.id) ?? []} data={data} actions={actions} close={() => onOpenChange(false)} /> : <div className="p-6 text-sm text-muted-foreground">This post no longer exists.</div>}
      </SheetContent>
    </Sheet>
  )
}

function Body({ post, targets, data, actions, close }: { post: Post; targets: PostTarget[]; data: PublisherData; actions: PostActions; close: () => void }) {
  const navigate = useNavigate()
  const member = useMemberLookup()
  const [tab, setTab] = useState(targets[0]?.id ?? '')
  const [changesOpen, setChangesOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  useEffect(() => {
    if (!targets.find((t) => t.id === tab) && targets[0]) setTab(targets[0].id)
  }, [targets, tab])
  const active = targets.find((t) => t.id === tab) ?? targets[0]
  const channel = active ? data.channelById.get(active.channel_id) : undefined
  const media = post.media_ids.map((id) => data.mediaById.get(id)).filter((m): m is NonNullable<typeof m> => !!m)
  const failedTargets = targets.filter((t) => t.status === 'failed' || (t.status !== 'published' && t.error))
  const totals = useMemo(() => ({
    reach: sum(targets, (t) => t.metrics.reach), likes: sum(targets, (t) => t.metrics.likes), comments: sum(targets, (t) => t.metrics.comments),
    shares: sum(targets, (t) => t.metrics.shares), clicks: sum(targets, (t) => t.metrics.clicks), impressions: sum(targets, (t) => t.metrics.impressions),
  }), [targets])
  const busy = actions.busy
  const editable = EDITABLE.includes(post.status) && actions.canDraft

  return (
    <div className="space-y-5 p-5">
      {post.approval_note && post.status === 'draft' && (
        <div className="flex gap-2.5 rounded-xl border border-warning/40 bg-warning-soft p-3 text-sm">
          <MessageSquareWarning className="mt-0.5 size-4 shrink-0 text-[#7a5500] dark:text-warning" />
          <div><div className="font-semibold">Changes requested</div><p className="text-muted-foreground">{post.approval_note}</p></div>
        </div>
      )}

      {failedTargets.length > 0 && (
        <div className="space-y-2 rounded-xl border border-danger/30 bg-danger-soft p-3">
          <div className="flex items-center gap-2 text-sm font-semibold"><AlertTriangle className="size-4 text-danger" /> {failedTargets.length === 1 ? 'One channel failed' : `${failedTargets.length} channels failed`}</div>
          {failedTargets.map((t) => (
            <div key={t.id} className="flex items-start gap-2 text-[13px]">
              <ChannelIcon type={t.channel_type} size={18} rounded="full" className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <span className="font-medium">{data.channelById.get(t.channel_id)?.name ?? CHANNELS[t.channel_type].shortLabel}</span>
                <p className="text-muted-foreground">{t.error ?? 'Unknown error'} · {t.attempts} attempt{t.attempts === 1 ? '' : 's'}</p>
              </div>
            </div>
          ))}
          <Button size="sm" variant="outline" loading={busy === `retry-${post.id}`} disabled={!actions.canDraft} onClick={() => actions.retry(post, targets)}><RotateCcw /> Retry failed channels</Button>
        </div>
      )}

      {/* Channel tabs + preview */}
      <div>
        <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Channel previews">
          {targets.map((t) => (
            <button key={t.id} role="tab" aria-selected={t.id === active?.id} onClick={() => setTab(t.id)} className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 text-xs font-medium transition', t.id === active?.id ? 'border-primary bg-primary-soft' : 'border-border hover:bg-muted')}>
              <ChannelIcon type={t.channel_type} size={18} rounded="full" />
              {CHANNELS[t.channel_type].shortLabel}
              <span className={cn('size-1.5 rounded-full', t.status === 'published' ? 'bg-success' : t.status === 'failed' ? 'bg-danger' : t.status === 'scheduled' ? 'bg-primary' : 'bg-muted-foreground/50')} aria-label={t.status} />
            </button>
          ))}
        </div>
        {active && (
          <motion.div key={active.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl bg-muted/50 p-4">
            <PlatformPreview
              type={active.channel_type}
              name={channel?.name ?? CHANNELS[active.channel_type].shortLabel}
              handle={channel?.handle ?? ''}
              followers={channel?.followers}
              text={bodyFor(post, active)}
              media={media}
              postType={post.post_type}
              firstComment={post.first_comment}
              metrics={active.status === 'published' ? active.metrics : null}
              when={post.published_at ?? post.scheduled_at}
            />
          </motion.div>
        )}
        {!targets.length && <p className="text-sm text-muted-foreground">No channels selected for this post.</p>}
      </div>

      {/* Metrics */}
      {post.status === 'published' || targets.some((t) => t.status === 'published') ? (
        <div>
          <h4 className="mb-2 text-sm font-semibold">Performance</h4>
          <div className="grid grid-cols-3 gap-2">
            {[[Eye, 'Reach', totals.reach], [Heart, 'Likes', totals.likes], [MessageCircle, 'Comments', totals.comments], [Share2, 'Shares', totals.shares], [MousePointerClick, 'Clicks', totals.clicks], [Eye, 'Impressions', totals.impressions]].map(([I, l, v]) => {
              const Icon = I as typeof Eye
              return (
                <div key={l as string} className="rounded-xl bg-muted/70 px-3 py-2">
                  <div className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground"><Icon className="size-3" />{l as string}</div>
                  <div className="text-base font-semibold tabular-nums">{fmt.compact(v as number)}</div>
                </div>
              )
            })}
          </div>
          <div className="mt-3 overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr><th className="px-3 py-2 font-medium">Channel</th><th className="px-3 py-2 text-right font-medium">Reach</th><th className="px-3 py-2 text-right font-medium">Engagement</th><th className="px-3 py-2 text-right font-medium">Rate</th></tr>
              </thead>
              <tbody>
                {targets.map((t) => {
                  const eng = t.metrics.likes + t.metrics.comments + t.metrics.shares
                  return (
                    <tr key={t.id} className="border-t border-border">
                      <td className="px-3 py-2"><span className="inline-flex items-center gap-1.5"><ChannelIcon type={t.channel_type} size={16} rounded="full" />{CHANNELS[t.channel_type].shortLabel}</span></td>
                      <td className="px-3 py-2 text-right tabular-nums">{fmt.number(t.metrics.reach)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{fmt.number(eng)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{t.metrics.reach ? fmt.percent(eng / t.metrics.reach) : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Timeline */}
      <div>
        <h4 className="mb-2 text-sm font-semibold">Status timeline</h4>
        <Timeline post={post} targets={targets} author={member(post.created_by)?.full_name} approver={member(post.approved_by)?.full_name} />
      </div>

      {/* Actions */}
      <div className="sticky bottom-0 -mx-5 -mb-5 flex flex-wrap gap-2 border-t border-border/60 bg-surface/90 px-5 py-3 backdrop-blur">
        {post.status === 'pending_approval' && (
          <>
            <Tooltip content={actions.canApprove ? null : permissionHint('publisher.approve')}>
              <span><Button size="sm" disabled={!actions.canApprove} loading={busy === `approve-${post.id}`} onClick={() => actions.approve(post, targets)}><Check /> Approve</Button></span>
            </Tooltip>
            <Tooltip content={actions.canApprove ? null : permissionHint('publisher.approve')}>
              <span><Button size="sm" variant="outline" disabled={!actions.canApprove} onClick={() => setChangesOpen(true)}><MessageSquareWarning /> Request changes</Button></span>
            </Tooltip>
          </>
        )}
        {post.status === 'draft' && (
          <Button size="sm" variant="soft" disabled={!actions.canDraft} loading={busy === `submit-${post.id}`} onClick={() => actions.submitForApproval(post)}><Send /> Submit for approval</Button>
        )}
        {['approved', 'scheduled'].includes(post.status) && (
          <Tooltip content={actions.canApprove ? null : permissionHint('publisher.approve')}>
            <span><Button size="sm" disabled={!actions.canApprove} loading={busy === `publish-${post.id}`} onClick={() => actions.publishNow(post)}><Send /> Publish now</Button></span>
          </Tooltip>
        )}
        {editable && <Button size="sm" variant="outline" onClick={() => { close(); navigate(`/publisher/compose/${post.id}`) }}><Pencil /> Edit</Button>}
        <Button size="sm" variant="ghost" disabled={!actions.canDraft} onClick={() => { close(); navigate(`/publisher/compose?duplicate=${post.id}`) }}><Copy /> Duplicate</Button>
        {post.status !== 'published' && (
          <Button size="sm" variant="ghost" className="ml-auto text-danger" disabled={!actions.canDraft} onClick={() => setConfirmDelete(true)} aria-label="Delete post"><Trash2 /></Button>
        )}
      </div>

      <RequestChangesDialog post={changesOpen ? post : null} onClose={() => setChangesOpen(false)} actions={actions} />
      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent title="Delete this post?" description="It will be removed from the calendar for every channel. This can’t be undone." size="sm">
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>Cancel</Button>
            <Button variant="destructive" loading={busy === `delete-${post.id}`} onClick={async () => { await actions.remove(post, targets); setConfirmDelete(false); close() }}>Delete post</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Timeline({ post, targets, author, approver }: { post: Post; targets: PostTarget[]; author?: string; approver?: string }) {
  const order = ['draft', 'pending_approval', 'approved', 'scheduled', 'published'] as const
  const reachedIdx = post.status === 'failed' ? 3 : order.indexOf(post.status as (typeof order)[number])
  const steps = [
    { key: 'draft', label: 'Drafted', detail: `${author ?? 'Someone'} · ${fmt.dateTime(post.created_at)}` },
    { key: 'pending_approval', label: 'Submitted for approval', detail: post.status === 'pending_approval' ? 'Waiting for a manager' : reachedIdx > 1 ? 'Reviewed' : '—' },
    { key: 'approved', label: 'Approved', detail: approver ? `by ${approver}` : reachedIdx >= 2 ? 'Approved' : '—' },
    { key: 'scheduled', label: 'Scheduled', detail: post.scheduled_at ? `${fmt.dateTime(post.scheduled_at)}${post.recurrence !== 'none' ? ` · repeats ${post.recurrence}` : ''}` : 'No time set' },
    post.status === 'failed'
      ? { key: 'failed', label: 'Failed', detail: post.error ?? 'Publishing failed' }
      : { key: 'published', label: 'Published', detail: post.published_at ? `${fmt.dateTime(post.published_at)} · ${targets.filter((t) => t.status === 'published').length}/${targets.length} channels` : '—' },
  ]
  return (
    <ol className="relative space-y-3 pl-6">
      <span className="absolute bottom-2 left-[7px] top-2 w-px bg-border" aria-hidden />
      {steps.map((s, i) => {
        const done = i <= reachedIdx || (s.key === 'failed')
        const current = i === reachedIdx || (s.key === 'failed')
        return (
          <motion.li key={s.key} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }} className="relative">
            <span className={cn('absolute -left-6 top-0.5 flex size-[15px] items-center justify-center rounded-full border-2 bg-surface',
              s.key === 'failed' ? 'border-danger bg-danger' : done ? 'border-primary bg-primary' : 'border-border')}>
              {done && s.key !== 'failed' && <Check className="size-2.5 text-dark" strokeWidth={3} />}
              {s.key === 'failed' && <span className="text-[9px] font-bold text-white">!</span>}
            </span>
            <div className={cn('text-[13px] font-medium', !done && 'text-muted-foreground')}>
              {s.label} {current && <Badge variant={s.key === 'failed' ? 'danger' : 'primary'} className="ml-1">Current</Badge>}
            </div>
            <div className="text-xs text-muted-foreground">{s.detail}</div>
          </motion.li>
        )
      })}
      {post.scheduled_at && post.status === 'scheduled' && (
        <li className="flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarClock className="size-3.5" /> Publishes {fmt.relative(post.scheduled_at)}</li>
      )}
    </ol>
  )
}
