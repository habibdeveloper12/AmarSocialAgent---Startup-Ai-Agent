// Post list with status filters, approval queue and failed-post recovery.

import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Hourglass, RotateCcw, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ErrorState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/primitives'
import type { PostActions } from './actions'
import { FilterBar, applyFilters, usePostFilters } from './Filters'
import type { PublisherData } from './lib'
import { PostList } from './PostList'

export function ListPage({ data, actions, openPost }: { data: PublisherData; actions: PostActions; openPost: (id: string) => void }) {
  const filters = usePostFilters()
  const [retryingAll, setRetryingAll] = useState(false)
  const posts = useMemo(() => {
    const list = applyFilters(data.posts, data, filters)
    // Newest activity first for published/failed; soonest first for everything else.
    return [...list].sort((a, b) => {
      const ka = a.scheduled_at ?? a.created_at
      const kb = b.scheduled_at ?? b.created_at
      return filters.status === 'published' || filters.status === 'failed' ? kb.localeCompare(ka) : ka.localeCompare(kb)
    })
  }, [data, filters])

  if (data.error) return <ErrorState error={data.error} onRetry={data.refetch} />

  const retryAll = async () => {
    setRetryingAll(true)
    for (const p of posts.filter((x) => x.status === 'failed')) await actions.retry(p, data.targetsByPost.get(p.id) ?? [])
    setRetryingAll(false)
  }

  return (
    <div className="space-y-4">
      <FilterBar filters={filters} data={data} />
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={filters.q} onChange={(e) => filters.setQ(e.target.value)} placeholder="Search captions…" className="pl-9" aria-label="Search posts" />
      </div>

      <AnimatePresence mode="wait">
        {filters.status === 'pending_approval' && (
          <motion.div key="pa" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-2 rounded-xl border border-warning/40 bg-warning-soft p-3 text-sm sm:flex-row sm:items-center">
            <Hourglass className="size-4 shrink-0 text-[#7a5500] dark:text-warning" />
            <div className="flex-1">
              <b>Approval queue.</b> {actions.canApprove ? 'Approve posts to schedule them, or send them back to the author with a note.' : 'A manager or above will review these posts before they’re scheduled.'}
            </div>
          </motion.div>
        )}
        {filters.status === 'failed' && (
          <motion.div key="f" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-2 rounded-xl border border-danger/30 bg-danger-soft p-3 text-sm sm:flex-row sm:items-center">
            <AlertTriangle className="size-4 shrink-0 text-danger" />
            <div className="flex-1"><b>Failed posts.</b> Fix the channel issue (e.g. reconnect an expired token), then retry. Retrying resets the failed channels and publishes again.</div>
            <Button size="sm" variant="outline" disabled={!actions.canDraft || !posts.length} loading={retryingAll} onClick={retryAll}><RotateCcw /> Retry all</Button>
          </motion.div>
        )}
      </AnimatePresence>

      <PostList
        posts={posts}
        data={data}
        actions={actions}
        openPost={openPost}
        groupByDay={!filters.status || !['published', 'failed'].includes(filters.status)}
        emptyTitle={filters.status === 'pending_approval' ? 'Nothing waiting for approval' : filters.status === 'failed' ? 'No failed posts' : filters.q || filters.channel || filters.status ? 'No posts match these filters' : undefined}
        emptyDescription={filters.status === 'pending_approval' ? 'You’re all caught up. New submissions will appear here.' : filters.status === 'failed' ? 'Every post published successfully. 🎉' : undefined}
      />
    </div>
  )
}
