// Live per-channel results after "Post now" / retry. Reads post_targets, which update in realtime.

import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Clock, Loader2, RotateCcw } from 'lucide-react'
import { f } from '@shared/db.ts'
import { CHANNELS } from '@shared/channels.ts'
import type { Channel, Post } from '@shared/types.ts'
import { ChannelIcon } from '@/components/channel'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { useList, useRow } from '@/data/hooks'
import { cn } from '@/lib/utils'

export function PublishResultsDialog({ postId, running, channelById, onClose, onRetry, onViewCalendar }: {
  postId: string | null
  running: boolean
  channelById: Map<string, Channel>
  onClose: () => void
  onRetry: (post: Post) => void
  onViewCalendar: () => void
}) {
  const targets = useList('post_targets', { filters: [f.eq('post_id', postId ?? '')] }, { enabled: !!postId, key: ['results', postId] })
  const post = useRow('posts', postId)
  const rows = targets.data ?? []
  const done = !running && rows.length > 0 && rows.every((t) => t.status !== 'publishing' && t.status !== 'pending')
  const failed = rows.filter((t) => t.status === 'failed')
  const queued = rows.filter((t) => t.status === 'scheduled' && t.error)
  const ok = rows.filter((t) => t.status === 'published')

  return (
    <Dialog open={!!postId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md" title={running || !done ? 'Publishing…' : failed.length ? 'Published with some problems' : queued.length ? 'Retry queued' : 'Published!'} description={done ? `${ok.length} of ${rows.length} channels published` : 'Sending your post to each channel'}>
        <DialogBody className="space-y-2">
          <AnimatePresence initial={false}>
            {rows.map((t, i) => {
              const ch = channelById.get(t.channel_id)
              const state = running && t.status !== 'published' && t.status !== 'failed' ? 'publishing' : t.status === 'scheduled' && t.error ? 'queued' : t.status
              return (
                <motion.div key={t.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}
                  className={cn('flex items-start gap-3 rounded-xl border p-3', state === 'published' ? 'border-success/40 bg-success-soft/60' : state === 'failed' ? 'border-danger/30 bg-danger-soft/60' : state === 'queued' ? 'border-warning/40 bg-warning-soft/60' : 'border-border')}>
                  <ChannelIcon type={t.channel_type} size={30} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold">{ch?.name ?? CHANNELS[t.channel_type].shortLabel}</div>
                    <div className="text-xs text-muted-foreground">
                      {state === 'published' ? `Live${t.external_id ? ` · ID ${t.external_id}` : ''}` : state === 'failed' ? `${t.error ?? 'Failed'} · ${t.attempts} attempt${t.attempts === 1 ? '' : 's'}` : state === 'queued' ? t.error : 'Publishing…'}
                    </div>
                  </div>
                  <span className="mt-0.5">
                    {state === 'published' ? <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', bounce: 0.5 }}><CheckCircle2 className="size-5 text-success" aria-label="Published" /></motion.span>
                      : state === 'failed' ? <AlertTriangle className="size-5 text-danger" aria-label="Failed" />
                      : state === 'queued' ? <Clock className="size-5 text-warning" aria-label="Retry queued" />
                      : <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Publishing" />}
                  </span>
                </motion.div>
              )
            })}
          </AnimatePresence>
          {!rows.length && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Preparing…</div>}
          {done && queued.length > 0 && <p className="text-xs text-muted-foreground">Temporary errors are retried automatically by the scheduler (up to 3 attempts), or you can retry now.</p>}
        </DialogBody>
        <DialogFooter>
          {done && (failed.length > 0 || queued.length > 0) && post.data && <Button variant="outline" onClick={() => onRetry(post.data!)}><RotateCcw /> Retry now</Button>}
          <Button variant="ghost" onClick={onViewCalendar} disabled={!done}>View calendar</Button>
          <Button onClick={onClose} disabled={!done}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
