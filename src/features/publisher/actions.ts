// Post workflow mutations shared by the calendar, list, detail sheet and composer.

import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import type { Post, PostTarget } from '@shared/types.ts'
import { useInvoke, useRemove, useUpdate } from '@/data/hooks'
import { useWorkspace } from '@/app/session'

export function usePostActions() {
  const { user, can } = useWorkspace()
  const qc = useQueryClient()
  const updatePost = useUpdate('posts')
  const updateTarget = useUpdate('post_targets')
  const removePost = useRemove('posts')
  const removeTarget = useRemove('post_targets')
  const publish = useInvoke<{ post: Post; failures: number }>('publish-post', { invalidate: ['posts', 'post_targets', 'notifications'] })
  const scheduler = useInvoke<{ processed: number; failed: number }>('post-scheduler', {
    invalidate: ['posts', 'post_targets', 'notifications'],
    success: (r) => (r.processed ? `Scheduler published ${r.processed} due post${r.processed === 1 ? '' : 's'}${r.failed ? ` (${r.failed} with failures)` : ''}` : 'Scheduler ran — nothing was due'),
  })
  const [busy, setBusy] = useState<string | null>(null)

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['posts'] })
    qc.invalidateQueries({ queryKey: ['post_targets'] })
  }

  async function run<T>(key: string, fn: () => Promise<T>): Promise<T | undefined> {
    setBusy(key)
    try {
      return await fn()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Something went wrong')
      return undefined
    } finally {
      setBusy(null)
      invalidate()
    }
  }

  return {
    busy,
    publishing: publish.isPending,
    schedulerRunning: scheduler.isPending,

    approve: (post: Post, targets: PostTarget[]) =>
      run(`approve-${post.id}`, async () => {
        const status = post.scheduled_at ? 'scheduled' : 'approved'
        await updatePost.mutateAsync({ id: post.id, patch: { status, approved_by: user?.id ?? null, approval_note: null } })
        for (const t of targets) if (t.status === 'pending') await updateTarget.mutateAsync({ id: t.id, patch: { status: 'scheduled' } })
        toast.success(status === 'scheduled' ? 'Approved and scheduled' : 'Approved — add a time to schedule it')
      }),

    requestChanges: (post: Post, note: string) =>
      run(`changes-${post.id}`, async () => {
        await updatePost.mutateAsync({ id: post.id, patch: { status: 'draft', approval_note: note.trim() || 'Changes requested', approved_by: null } })
        toast.success('Sent back to the author with your note')
      }),

    submitForApproval: (post: Post) =>
      run(`submit-${post.id}`, async () => {
        await updatePost.mutateAsync({ id: post.id, patch: { status: 'pending_approval' } })
        toast.success('Submitted for approval')
      }),

    retry: (post: Post, targets: PostTarget[]) =>
      run(`retry-${post.id}`, async () => {
        const failed = targets.filter((t) => t.status === 'failed' || (t.status !== 'published' && t.error))
        for (const t of failed) await updateTarget.mutateAsync({ id: t.id, patch: { status: 'scheduled', error: null, attempts: 0 } })
        await updatePost.mutateAsync({ id: post.id, patch: { status: 'scheduled', error: null } })
        const res = await publish.mutateAsync({ postId: post.id })
        if (res.post.status === 'published') toast.success('Published on every channel')
        else if (res.post.status === 'failed') toast.error('Some channels failed again', { description: res.post.error ?? undefined })
        else toast.message('Retry queued', { description: 'A temporary error occurred. The scheduler will try again shortly.' })
        return res
      }),

    publishNow: (post: Post) =>
      run(`publish-${post.id}`, async () => {
        await updatePost.mutateAsync({ id: post.id, patch: { status: 'scheduled', scheduled_at: new Date().toISOString(), approved_by: post.approved_by ?? user?.id ?? null } })
        const res = await publish.mutateAsync({ postId: post.id })
        if (res.post.status === 'published') toast.success('Published')
        else if (res.post.status === 'failed') toast.error('Publishing failed', { description: res.post.error ?? undefined })
        else toast.message('Retry queued', { description: 'A temporary error occurred. The scheduler will retry.' })
        return res
      }),

    reschedule: (post: Post, iso: string) =>
      run(`move-${post.id}`, async () => {
        await updatePost.mutateAsync({ id: post.id, patch: { scheduled_at: iso } })
      }),

    remove: (post: Post, targets: PostTarget[]) =>
      run(`delete-${post.id}`, async () => {
        for (const t of targets) await removeTarget.mutateAsync(t.id)
        await removePost.mutateAsync(post.id)
        toast.success('Post deleted')
      }),

    runScheduler: () => scheduler.mutateAsync({}).catch(() => undefined),
    canApprove: can('publisher.approve'),
    canDraft: can('publisher.draft'),
  }
}
export type PostActions = ReturnType<typeof usePostActions>
