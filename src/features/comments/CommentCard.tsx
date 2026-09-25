// One comment thread: the top-level comment, its replies, moderation actions and the inline composer.

import { AnimatePresence, motion } from 'framer-motion'
import { Eye, EyeOff, Heart, Lock, MessageSquareReply, Sparkles, Trash2, UserRound, Zap } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CHANNELS } from '@shared/channels.ts'
import type { Comment, CommentRule } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { CapabilityGate, ChannelBadge } from '@/components/channel'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter, Tooltip } from '@/components/ui/overlays'
import { Badge, Card } from '@/components/ui/primitives'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt } from '@/lib/utils'
import { CommentStatusBadge, Gated, SentimentBadge } from './parts'
import { ReplyComposer, type ReplyMode } from './ReplyComposer'
import { useCommentActions } from './useCommentActions'

export function CommentCard({
  comment, replies, rule, showPost = true, onFilterPost,
}: {
  comment: Comment
  replies: Comment[]
  rule?: CommentRule
  showPost?: boolean
  onFilterPost?: (key: string) => void
}) {
  const { can } = useWorkspace()
  const allowed = can('comments.moderate')
  const hint = permissionHint('comments.moderate')
  const actions = useCommentActions()
  const [composer, setComposer] = useState<{ mode: ReplyMode; text: string } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Comment | null>(null)
  const hidden = comment.status === 'hidden'
  const busy = (a: string) => actions.pendingId === comment.id && actions.pendingAction === a
  const visibleReplies = replies.filter((r) => r.status !== 'deleted')

  const open = (mode: ReplyMode, text = '') => setComposer({ mode, text })

  return (
    <Card className={cn('p-4 sm:p-5', hidden && 'bg-muted/40')}>
      {showPost && (
        <button
          type="button"
          onClick={() => onFilterPost?.(comment.post_id ?? `title:${comment.post_title}`)}
          className="mb-3 flex w-full min-w-0 items-center gap-2.5 rounded-lg bg-muted/60 px-2.5 py-1.5 text-left text-xs text-muted-foreground transition hover:bg-muted"
          title="Show only comments on this post"
        >
          {comment.post_thumbnail ? (
            <img src={comment.post_thumbnail} alt="" className="size-7 shrink-0 rounded-md object-cover" />
          ) : (
            <span className="size-7 shrink-0 rounded-md bg-primary-soft" aria-hidden />
          )}
          <span className="min-w-0 flex-1 truncate">
            On {CHANNELS[comment.channel_type].shortLabel} post: <span className="font-medium text-foreground">{comment.post_title}</span>
          </span>
        </button>
      )}

      <div className="flex gap-3">
        <div className="relative shrink-0 self-start">
          <Avatar name={comment.author_name} src={comment.author_avatar} size={40} />
          <span className="absolute -bottom-0.5 -right-0.5"><ChannelBadge type={comment.channel_type} /></span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold">{comment.author_name}</span>
            <span className="text-xs text-muted-foreground" title={fmt.dateTime(comment.created_at)}>{fmt.relative(comment.created_at)}</span>
            <SentimentBadge sentiment={comment.sentiment} />
            <CommentStatusBadge status={comment.status} />
            {rule && (
              <Tooltip content={`Matched auto-rule “${rule.name}”`}>
                <Badge variant="outline" tabIndex={0}><Zap aria-hidden />{rule.name}</Badge>
              </Tooltip>
            )}
          </div>
          <p className={cn('mt-1.5 whitespace-pre-wrap break-words text-[15px] leading-relaxed', hidden && 'text-muted-foreground')}>{comment.body}</p>
          {hidden && <p className="mt-1 text-xs text-muted-foreground">Hidden from the public post — only your team can see it.</p>}

          <div className="mt-3 flex flex-wrap items-center gap-1">
            <Gated allowed={allowed} hint={hint}>
              <CapabilityGate channel={comment.channel_type} capability="can_reply_comments">
                <Button size="sm" variant="ghost" disabled={!allowed} onClick={() => open('public')} aria-expanded={composer?.mode === 'public'}>
                  <MessageSquareReply /> Reply
                </Button>
              </CapabilityGate>
            </Gated>
            <Gated allowed={allowed} hint={hint}>
              <CapabilityGate channel={comment.channel_type} capability="can_reply_comments">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!allowed}
                  loading={busy('like') || busy('unlike')}
                  aria-pressed={comment.liked}
                  onClick={() => actions.run(comment.id, comment.liked ? 'unlike' : 'like')}
                >
                  {!(busy('like') || busy('unlike')) && <Heart className={cn(comment.liked && 'fill-primary text-primary')} />}
                  {comment.liked ? 'Liked' : 'Like'}
                </Button>
              </CapabilityGate>
            </Gated>
            <Gated allowed={allowed} hint={hint}>
              <CapabilityGate channel={comment.channel_type} capability="can_send_dms">
                <Button size="sm" variant="ghost" disabled={!allowed} onClick={() => open('dm')} aria-expanded={composer?.mode === 'dm'}>
                  <Lock /> <span className="sm:hidden">DM</span><span className="hidden sm:inline">Reply privately by DM</span>
                </Button>
              </CapabilityGate>
            </Gated>
            <Gated allowed={allowed} hint={hint}>
              <Button
                size="sm"
                variant="ghost"
                disabled={!allowed}
                loading={busy('hide') || busy('unhide')}
                onClick={() => actions.run(comment.id, hidden ? 'unhide' : 'hide')}
              >
                {!(busy('hide') || busy('unhide')) && (hidden ? <Eye /> : <EyeOff />)}
                {hidden ? 'Unhide' : 'Hide'}
              </Button>
            </Gated>
            <Gated allowed={allowed} hint={hint}>
              <Button size="icon-sm" variant="ghost" disabled={!allowed} aria-label="Delete comment" onClick={() => setConfirmDelete(comment)}>
                <Trash2 />
              </Button>
            </Gated>
            <span className="ml-auto">
              {comment.contact_id ? (
                <Link to={`/contacts/${comment.contact_id}`} className="inline-flex items-center gap-1 text-xs font-medium text-[#2b6cb0] hover:underline dark:text-accent">
                  <UserRound className="size-3.5" /> View contact
                </Link>
              ) : (
                <Tooltip content="A contact is created when you reply privately by DM.">
                  <span tabIndex={0} className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <UserRound className="size-3.5" /> No contact yet
                  </span>
                </Tooltip>
              )}
            </span>
          </div>

          {comment.status === 'unreplied' && comment.ai_suggestion && !composer && (
            <div className="mt-3 flex flex-col gap-2 rounded-lg bg-accent-soft/60 px-3 py-2 sm:flex-row sm:items-center">
              <p className="min-w-0 flex-1 text-[13px]">
                <Sparkles className="mr-1.5 inline size-3.5 align-[-2px]" aria-hidden />
                <span className="font-semibold">Suggested reply: </span>
                <span className="text-muted-foreground">{comment.ai_suggestion}</span>
              </p>
              <Gated allowed={allowed} hint={hint}>
                <CapabilityGate channel={comment.channel_type} capability="can_reply_comments">
                  <Button size="sm" variant="outline" disabled={!allowed} onClick={() => open('public', comment.ai_suggestion ?? '')}>
                    Use this reply
                  </Button>
                </CapabilityGate>
              </Gated>
            </div>
          )}

          <AnimatePresence initial={false}>
            {composer && (
              <motion.div key="composer" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }} className="overflow-hidden">
                <ReplyComposer
                  key={`${composer.mode}-${composer.text}`}
                  comment={comment}
                  initialMode={composer.mode}
                  initialText={composer.text}
                  actions={actions}
                  onDone={() => setComposer(null)}
                  onCancel={() => setComposer(null)}
                />
              </motion.div>
            )}
          </AnimatePresence>

          {visibleReplies.length > 0 && (
            <ul className="mt-4 space-y-3 border-l-2 border-border pl-3 sm:pl-4" aria-label={`Replies to ${comment.author_name}`}>
              {visibleReplies.map((r) => (
                <li key={r.id} className="flex gap-2.5">
                  <Avatar name={r.author_name} src={r.author_avatar} size={28} />
                  <div className="min-w-0 flex-1 rounded-xl bg-muted/60 px-3 py-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-sm font-semibold">{r.author_name}</span>
                      {r.is_own && <Badge variant="primary">You</Badge>}
                      {r.rule_id && <Badge variant="outline"><Zap aria-hidden />Auto reply</Badge>}
                      <span className="text-xs text-muted-foreground">{fmt.relative(r.created_at)}</span>
                      <span className="ml-auto">
                        <Gated allowed={allowed} hint={hint}>
                          <Button size="icon-sm" variant="ghost" className="size-7" disabled={!allowed} aria-label="Delete reply" onClick={() => setConfirmDelete(r)}>
                            <Trash2 className="!size-3.5" />
                          </Button>
                        </Gated>
                      </span>
                    </div>
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{r.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <Dialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <DialogContent size="sm" title={confirmDelete?.is_own ? 'Delete your reply?' : 'Delete this comment?'} description={`It will be removed from ${CHANNELS[comment.channel_type].label}. This can’t be undone — hide it instead if you might need it later.`}>
          <DialogBody>
            <blockquote className="rounded-lg border-l-4 border-border bg-muted/60 px-3 py-2 text-sm">
              <span className="font-semibold">{confirmDelete?.author_name}: </span>
              {confirmDelete?.body}
            </blockquote>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>Cancel</Button>
            <Button
              variant="destructive"
              loading={actions.pendingAction === 'delete'}
              onClick={() => confirmDelete && actions.run(confirmDelete.id, 'delete', undefined, { onSuccess: () => setConfirmDelete(null) })}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
