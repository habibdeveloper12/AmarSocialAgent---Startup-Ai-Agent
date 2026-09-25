import { motion } from 'framer-motion'
import { Inbox, PenSquare, Sparkles } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { f } from '@shared/db.ts'
import { ErrorState, PageHeader } from '@/components/common'
import { Button } from '@/components/ui/button'
import { useList } from '@/data/hooks'
import { useWorkspace } from '@/app/session'
import { fmt } from '@/lib/utils'
import { ActivityFeed } from './ActivityFeed'
import { AdSpendLeadsChart, EngagementChart, MessagesByChannelChart } from './DashboardCharts'
import { KpiGrid } from './KpiGrid'
import { NeedsAttention } from './NeedsAttention'
import { useDashboardData } from './useDashboardData'

function greeting(d = new Date()) {
  const h = d.getHours()
  if (h < 5) return 'Working late'
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

export default function Dashboard() {
  const { workspace, profile, user, can } = useWorkspace()
  const data = useDashboardData()
  const firstName = (profile?.full_name || user?.email || 'there').split(/[\s@]/)[0]

  // Contact names for the activity feed and attention list.
  const contactIds = useMemo(() => {
    const convs = data.conversations.data ?? []
    const ids = new Set<string>()
    convs.slice(0, 8).forEach((c) => ids.add(c.contact_id))
    convs.filter((c) => c.status === 'open' && (c.needs_human || c.unread_count > 0)).forEach((c) => ids.add(c.contact_id))
    return [...ids].sort()
  }, [data.conversations.data])
  const contactsQ = useList('contacts', { filters: [f.in('id', contactIds)] }, { enabled: contactIds.length > 0 })
  const contacts = useMemo(() => new Map((contactsQ.data ?? []).map((c) => [c.id, c])), [contactsQ.data])
  const namesLoading = contactIds.length > 0 && contactsQ.isLoading

  const today = fmt.date(new Date().toISOString(), 'EEEE d MMMM')
  const unanswered = data.kpis?.unanswered ?? 0

  return (
    <>
      <PageHeader
        title={
          <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="inline-flex items-center gap-2">
            {greeting()}, {firstName}
            <motion.span initial={{ rotate: -20, scale: 0.6 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', delay: 0.15 }} aria-hidden>
              <Sparkles className="size-5 text-primary" />
            </motion.span>
          </motion.span>
        }
        description={
          <>
            {today} · <span className="font-medium text-foreground">{workspace.name}</span>
            {data.kpis && (unanswered > 0 ? <> · {unanswered} conversation{unanswered === 1 ? '' : 's'} waiting on your team.</> : <> · Your inbox is under control.</>)}
          </>
        }
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link to="/inbox"><Inbox /> Open inbox</Link>
            </Button>
            {can('publisher.draft') && (
              <Button size="sm" asChild>
                <Link to="/publisher?compose=1"><PenSquare /> Create post</Link>
              </Button>
            )}
          </>
        }
      />

      {data.error ? (
        <ErrorState error={data.error} onRetry={data.refetch} />
      ) : (
        <div className="space-y-5">
          <KpiGrid kpis={data.kpis} currency={workspace.currency || 'AUD'} />

          <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
            <MessagesByChannelChart data={data.messagesByChannel} />
            <EngagementChart data={data.engagementSeries} />
            <div className="lg:col-span-2 xl:col-span-1 [&>*]:h-full">
              <AdSpendLeadsChart data={data.adSeries} currency={workspace.currency || 'AUD'} />
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2 lg:[&>*]:h-[480px]">
            <NeedsAttention
              conversations={data.conversations.data}
              contacts={contacts}
              posts={data.posts.data}
              campaigns={data.campaigns.data}
              ads={data.ads.data}
              alerts={data.alerts.data}
              channels={data.channels.data}
              loading={data.conversations.isLoading || data.posts.isLoading || data.alerts.isLoading || namesLoading}
            />
            <ActivityFeed
              notifications={data.notifications.data}
              audit={data.audit.data}
              conversations={data.conversations.data}
              contacts={contacts}
              loading={data.notifications.isLoading || data.conversations.isLoading || namesLoading}
            />
          </div>
        </div>
      )}
    </>
  )
}
