// /comments — every comment across posts and channels, threaded, filtered and paginated.

import { MessageSquareDashed, MessagesSquare } from 'lucide-react'
import type * as React from 'react'
import { useEffect, useMemo, useState } from 'react'
import { keepPreviousData } from '@tanstack/react-query'
import type { ChannelType } from '@shared/channels.ts'
import { f } from '@shared/db.ts'
import type { Comment, Sentiment } from '@shared/types.ts'
import { EmptyState, ErrorState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/form-controls'
import { Card, Skeleton } from '@/components/ui/primitives'
import { useInfiniteList, useList } from '@/data/hooks'
import { fmt } from '@/lib/utils'
import { CommentCard } from './CommentCard'
import { FilterBar, type FacetCounts } from './Filters'
import { CommentKpis, SentimentBreakdown, VolumeChart } from './Insights'
import { COMMENT_CHANNELS, DEFAULT_FILTERS, feedFilters, matches, postKey, SENTIMENTS, STATUS_FILTERS, type FeedFilters } from './lib'

const PAGE = 20

export function CommentFeed({ simulateButton }: { simulateButton?: React.ReactNode }) {
  const [filters, setFilters] = useState<FeedFilters>(DEFAULT_FILTERS)
  const [search, setSearch] = useState('')
  const [view, setView] = useState<'latest' | 'post'>('latest')
  const patch = (p: Partial<FeedFilters>) => setFilters((x) => ({ ...x, ...p }))

  useEffect(() => {
    const t = setTimeout(() => setFilters((x) => ({ ...x, term: search.trim() })), 200)
    return () => clearTimeout(t)
  }, [search])

  // All comments (for KPIs, facet counts and the chart); the feed itself is paginated.
  const allQ = useList('comments', { order: [{ column: 'created_at', ascending: false }] })
  const rulesQ = useList('comment_rules')
  const all = useMemo(() => allQ.data ?? [], [allQ.data])
  const ruleById = useMemo(() => new Map((rulesQ.data ?? []).map((r) => [r.id, r])), [rulesQ.data])

  const counts = useMemo<FacetCounts>(() => {
    const channel = new Map<ChannelType, number>()
    const posts = new Map<string, { key: string; title: string; count: number }>()
    const status = Object.fromEntries(STATUS_FILTERS.map((s) => [s.value, 0])) as FacetCounts['status']
    const sentiment = Object.fromEntries([...SENTIMENTS.map((s) => [s.value, 0]), ['all', 0]]) as FacetCounts['sentiment']
    for (const c of all) {
      if (matches(c, filters, 'channel')) channel.set(c.channel_type, (channel.get(c.channel_type) ?? 0) + 1)
      if (matches(c, filters, 'postId')) {
        const k = postKey(c)
        const p = posts.get(k) ?? { key: k, title: c.post_title, count: 0 }
        p.count++
        posts.set(k, p)
      }
      if (matches(c, filters, 'status')) {
        status.all++
        if (c.status in status) status[c.status as keyof typeof status]++
      }
      if (matches(c, filters, 'sentiment')) {
        sentiment.all++
        sentiment[c.sentiment]++
      }
    }
    return { channel, post: [...posts.values()].sort((a, b) => b.count - a.count), status, sentiment }
  }, [all, filters])

  const channels = useMemo(() => {
    const present = new Set(all.map((c) => c.channel_type))
    return COMMENT_CHANNELS.filter((t) => present.has(t))
  }, [all])

  const spec = useMemo(() => ({ filters: feedFilters(filters), order: [{ column: 'created_at', ascending: false }] }), [filters])
  const feedQ = useInfiniteList('comments', spec, PAGE)
  const rows = useMemo(() => {
    const seen = new Set<string>()
    return (feedQ.data?.pages ?? []).flatMap((p) => p.rows).filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
  }, [feedQ.data])
  const total = counts.status[filters.status]

  const ids = useMemo(() => rows.map((r) => r.id), [rows])
  const repliesQ = useList(
    'comments',
    { filters: [f.in('parent_id', ids)], order: [{ column: 'created_at', ascending: true }] },
    { enabled: ids.length > 0, placeholderData: keepPreviousData, key: ['replies', ids.join(',')] },
  )
  const repliesByParent = useMemo(() => {
    const m = new Map<string, Comment[]>()
    for (const r of repliesQ.data ?? []) {
      if (!r.parent_id) continue
      const list = m.get(r.parent_id) ?? []
      list.push(r)
      m.set(r.parent_id, list)
    }
    return m
  }, [repliesQ.data])

  const groups = useMemo(() => {
    if (view !== 'post') return null
    const m = new Map<string, Comment[]>()
    for (const r of rows) {
      const k = postKey(r)
      m.set(k, [...(m.get(k) ?? []), r])
    }
    return [...m.values()]
  }, [rows, view])

  const pick = (p: { status?: 'unreplied'; sentiment?: Sentiment }) => patch({ ...p })
  const filtered = filters.channel !== 'all' || filters.postId !== 'all' || filters.sentiment !== 'all' || filters.status !== 'all' || !!filters.term

  const card = (c: Comment, showPost = true) => (
    <CommentCard
      key={c.id}
      comment={c}
      replies={repliesByParent.get(c.id) ?? []}
      rule={c.rule_id ? ruleById.get(c.rule_id) : undefined}
      showPost={showPost}
      onFilterPost={(k) => patch({ postId: k })}
    />
  )

  return (
    <div className="space-y-6">
      <CommentKpis comments={all} loading={allQ.isLoading} onPick={pick} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0 space-y-4" aria-label="Comments">
          <FilterBar filters={filters} search={search} onSearch={setSearch} onChange={patch} counts={counts} channels={channels} />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {feedQ.isLoading ? 'Loading comments…' : `Showing ${fmt.number(rows.length)} of ${fmt.number(total)} comment${total === 1 ? '' : 's'}`}
            </p>
            <Segmented<'latest' | 'post'> size="sm" value={view} onChange={setView} options={[{ value: 'latest', label: 'Latest' }, { value: 'post', label: 'By post' }]} />
          </div>

          {feedQ.isError ? (
            <ErrorState error={feedQ.error} onRetry={() => feedQ.refetch()} />
          ) : feedQ.isLoading ? (
            <FeedSkeleton />
          ) : rows.length === 0 ? (
            <Card>
              {filtered ? (
                <EmptyState
                  icon={MessageSquareDashed}
                  title="No comments match these filters"
                  description="Try a different channel, post or sentiment — or clear the filters to see everything."
                  action={<Button variant="outline" onClick={() => { setSearch(''); setFilters(DEFAULT_FILTERS) }}>Clear filters</Button>}
                />
              ) : (
                <EmptyState
                  icon={MessagesSquare}
                  title="No comments yet"
                  description="Comments on your Facebook, Instagram, LinkedIn, YouTube and other posts will appear here so your team can reply in one place."
                  action={simulateButton}
                />
              )}
            </Card>
          ) : groups ? (
            <div className="space-y-6">
              {groups.map((g) => (
                <div key={postKey(g[0])} className="space-y-3">
                  <button type="button" onClick={() => patch({ postId: postKey(g[0]) })} className="flex w-full min-w-0 items-center gap-3 text-left" title="Show only this post">
                    {g[0].post_thumbnail ? <img src={g[0].post_thumbnail} alt="" className="size-10 shrink-0 rounded-lg object-cover" /> : <span className="size-10 shrink-0 rounded-lg bg-primary-soft" aria-hidden />}
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{g[0].post_title}</span>
                      <span className="text-xs text-muted-foreground">{g.length} loaded comment{g.length === 1 ? '' : 's'}</span>
                    </span>
                  </button>
                  {g.map((c) => card(c, false))}
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3">{rows.map((c) => card(c))}</div>
          )}

          {feedQ.hasNextPage && (
            <div className="flex justify-center pt-2">
              <Button variant="outline" loading={feedQ.isFetchingNextPage} onClick={() => feedQ.fetchNextPage()}>
                Load more comments
              </Button>
            </div>
          )}
        </section>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start" aria-label="Comment insights">
          <VolumeChart comments={all} loading={allQ.isLoading} />
          <SentimentBreakdown
            counts={counts.sentiment}
            active={filters.sentiment}
            onPick={(s) => patch({ sentiment: s })}
            loading={allQ.isLoading}
          />
        </aside>
      </div>
    </div>
  )
}

function FeedSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <Card key={i} className="space-y-3 p-5">
          <Skeleton className="h-9 w-full" />
          <div className="flex gap-3">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-1/3" />
              <Skeleton className="h-3 w-5/6" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          </div>
        </Card>
      ))}
    </div>
  )
}
