// /analytics (Social) — followers, reach and engagement across connected social channels, plus top posts.

import { Heart, Megaphone, PenSquare, Percent, Users } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { f } from '@shared/db.ts'
import type { ChannelMetricDaily, Post, PostTarget } from '@shared/types.ts'
import { useChartColors } from '@/components/charts'
import { ChannelChip } from '@/components/channel'
import { ErrorState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { useList } from '@/data/hooks'
import { fmt } from '@/lib/utils'
import { CategoryBars, TrendChart } from '../ads/ui'
import { ChartBox, ChartGrid, DataTable, GhostLegend, KpiRow, kpiReport, tableReport, type Column, type KpiDef } from './components'
import { useAnalytics, useRegisterReport } from './context'
import { channelLabels, inRange, pct, perDay, ratio, trendRows, within, type DateRange } from './lib'

type TopPost = PostTarget & { post: Post | undefined; engagement: number; rate: number }

function followersAt(metrics: ChannelMetricDaily[], date: string) {
  const latest = new Map<string, ChannelMetricDaily>()
  for (const m of metrics) {
    if (m.date > date) continue
    const cur = latest.get(m.channel_id)
    if (!cur || cur.date < m.date) latest.set(m.channel_id, m)
  }
  return latest
}

const engagementOf = (t: PostTarget) => t.metrics.likes + t.metrics.comments + t.metrics.shares + t.metrics.clicks

const COLUMNS: Column<TopPost>[] = [
  { header: 'Post', cell: (r) => <span className="line-clamp-2 max-w-xs">{r.body_override ?? r.post?.body ?? '—'}</span>, csv: (r) => r.body_override ?? r.post?.body ?? '' },
  { header: 'Channel', cell: (r) => <ChannelChip type={r.channel_type} />, csv: (r) => r.channel_type },
  { header: 'Published', cell: (r) => <span className="whitespace-nowrap">{fmt.date(r.published_at)}</span>, csv: (r) => r.published_at?.slice(0, 10) },
  { header: 'Reach', align: 'right', cell: (r) => fmt.number(r.metrics.reach), csv: (r) => r.metrics.reach },
  { header: 'Likes', align: 'right', cell: (r) => fmt.number(r.metrics.likes), csv: (r) => r.metrics.likes },
  { header: 'Comments', align: 'right', cell: (r) => fmt.number(r.metrics.comments), csv: (r) => r.metrics.comments },
  { header: 'Shares', align: 'right', cell: (r) => fmt.number(r.metrics.shares), csv: (r) => r.metrics.shares },
  { header: 'Clicks', align: 'right', cell: (r) => fmt.number(r.metrics.clicks), csv: (r) => r.metrics.clicks },
  { header: 'Eng. rate', align: 'right', cell: (r) => pct(r.rate), csv: (r) => (r.rate * 100).toFixed(2) + '%' },
]

export function SocialTab() {
  const { range, prev, fetchFrom, compare } = useAnalytics()
  const navigate = useNavigate()
  const c = useChartColors()
  const channels = useList('channels')
  const metrics = useList('channel_metrics_daily', { filters: [f.gte('date', fetchFrom), f.lte('date', range.to)] })
  const targets = useList('post_targets', { filters: [f.eq('status', 'published')] })
  const posts = useList('posts', { filters: [f.eq('status', 'published')] })
  const loading = channels.isLoading || metrics.isLoading || targets.isLoading || posts.isLoading
  const error = channels.error ?? metrics.error ?? targets.error ?? posts.error

  const data = useMemo(() => {
    const m = metrics.data ?? []
    const cur = within(m, range, (x) => x.date)
    const before = within(m, prev, (x) => x.date)
    const fCur = followersAt(m, range.to)
    const fPrev = followersAt(m.filter((x) => x.date <= prev.to), prev.to)
    const sumF = (map: Map<string, ChannelMetricDaily>) => [...map.values()].reduce((s, x) => s + x.followers, 0)
    const sum = (rows: ChannelMetricDaily[], k: 'reach' | 'engagement' | 'impressions') => rows.reduce((s, x) => s + x[k], 0)
    const publishedIn = (r: DateRange) => (targets.data ?? []).filter((t) => t.published_at && inRange(t.published_at, r))

    const kpis: KpiDef[] = [
      { label: 'Followers', current: sumF(fCur), previous: sumF(fPrev), format: fmt.compact, icon: Users },
      { label: 'Reach', current: sum(cur, 'reach'), previous: sum(before, 'reach'), format: fmt.compact, icon: Megaphone },
      { label: 'Engagements', current: sum(cur, 'engagement'), previous: sum(before, 'engagement'), format: fmt.number, icon: Heart },
      { label: 'Engagement rate', current: ratio(sum(cur, 'engagement'), sum(cur, 'reach')), previous: ratio(sum(before, 'engagement'), sum(before, 'reach')), format: pct, icon: Percent, empty: !sum(cur, 'reach') },
      { label: 'Posts published', current: publishedIn(range).length, previous: publishedIn(prev).length, format: fmt.number, icon: PenSquare },
    ]

    const reach = trendRows(range, { reach: perDay(cur, range, (x) => x.date, (x) => x.reach) }, compare ? perDay(before, prev, (x) => x.date, (x) => x.reach) : undefined)
    const engagement = trendRows(range, { engagement: perDay(cur, range, (x) => x.date, (x) => x.engagement) }, compare ? perDay(before, prev, (x) => x.date, (x) => x.engagement) : undefined)

    const chName = channelLabels(channels.data ?? [])
    const byChannel = new Map<string, { engagement: number; reach: number; first?: ChannelMetricDaily; last?: ChannelMetricDaily }>()
    for (const x of cur) {
      const row = byChannel.get(x.channel_id) ?? { engagement: 0, reach: 0 }
      row.engagement += x.engagement
      row.reach += x.reach
      if (!row.first || x.date < row.first.date) row.first = x
      if (!row.last || x.date > row.last.date) row.last = x
      byChannel.set(x.channel_id, row)
    }
    const perChannel = [...byChannel.entries()].map(([id, v]) => ({ id, name: chName.get(id) ?? 'Channel', ...v, growth: (v.last?.followers ?? 0) - (v.first?.followers ?? 0) }))

    const postMap = new Map((posts.data ?? []).map((p) => [p.id, p]))
    const top: TopPost[] = publishedIn(range)
      .map((t) => ({ ...t, post: postMap.get(t.post_id), engagement: engagementOf(t), rate: ratio(engagementOf(t), t.metrics.reach) }))
      .sort((a, b) => b.engagement - a.engagement)
      .slice(0, 15)

    return { kpis, reach, engagement, perChannel, top, hasMetrics: cur.length > 0 }
  }, [metrics.data, targets.data, posts.data, channels.data, range, prev, compare])


  const report = useMemo(() => (loading ? null : { tab: 'Social', kpis: kpiReport(data.kpis), tables: [tableReport('Top posts', COLUMNS, data.top)] }), [loading, data])
  useRegisterReport(report)

  if (error) return <ErrorState error={error} onRetry={() => { channels.refetch(); metrics.refetch(); targets.refetch() }} />

  const barH = Math.max(160, data.perChannel.length * 34 + 30)
  return (
    <div className="space-y-6">
      <KpiRow items={data.kpis} loading={loading} />
      <ChartGrid>
        <ChartBox title="Daily reach" description="Unique people who saw your content, all channels" loading={loading} empty={!data.hasMetrics} legend={<GhostLegend label="Reach" />}>
          <TrendChart kind="area" data={data.reach} series={[{ key: 'reach', name: 'Reach', color: c.series[0] }]} ghost={compare} format={fmt.compact} />
        </ChartBox>
        <ChartBox title="Daily engagements" description="Likes, comments, shares and clicks, all channels" loading={loading} empty={!data.hasMetrics} legend={<GhostLegend label="Engagements" />}>
          <TrendChart kind="line" data={data.engagement} series={[{ key: 'engagement', name: 'Engagements', color: c.series[0] }]} ghost={compare} format={fmt.number} />
        </ChartBox>
        <ChartBox title="Engagements by channel" description="Total for the period" loading={loading} empty={!data.perChannel.length} height={barH}>
          <CategoryBars layout="horizontal" name="Engagements" format={fmt.number} data={[...data.perChannel].sort((a, b) => b.engagement - a.engagement).map((r) => ({ label: r.name, value: r.engagement, color: c.series[0] }))} />
        </ChartBox>
        <ChartBox title="Follower growth by channel" description="Net new followers during the period" loading={loading} empty={!data.perChannel.length} height={barH}>
          <CategoryBars layout="horizontal" name="New followers" format={fmt.number} data={[...data.perChannel].sort((a, b) => b.growth - a.growth).map((r) => ({ label: r.name, value: r.growth, color: c.series[0] }))} />
        </ChartBox>
      </ChartGrid>
      <DataTable
        title="Top posts"
        description="Published in this period, ranked by engagements"
        columns={COLUMNS}
        rows={data.top}
        rowKey={(r) => r.id}
        loading={loading}
        emptyIcon={PenSquare}
        emptyTitle="No posts published in this period"
        emptyDescription="Publish or schedule a post to start seeing what resonates with your audience."
        emptyAction={<Button size="sm" onClick={() => navigate('/publisher')}>Create a post</Button>}
      />
    </div>
  )
}
