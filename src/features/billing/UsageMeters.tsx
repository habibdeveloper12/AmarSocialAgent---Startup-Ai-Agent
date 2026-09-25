import { AlertTriangle, Bot, CalendarClock, CheckCircle2, Mic, OctagonAlert, Radio, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { UsageMetric } from '@shared/types.ts'
import { EmptyState } from '@/components/common'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Progress, Skeleton } from '@/components/ui/primitives'
import { cn, fmt } from '@/lib/utils'
import { formatLimit, METRIC_META } from './catalogue'
import { meterLevel, type Meter } from './useBillingData'

const ICONS: Record<UsageMetric, typeof Bot> = {
  channels: Radio,
  seats: Users,
  ai_conversations: Bot,
  voice_minutes: Mic,
  scheduled_posts: CalendarClock,
}

const LINKS: Record<UsageMetric, string> = {
  channels: '/channels',
  seats: '/settings',
  ai_conversations: '/ai-agents',
  voice_minutes: '/voice',
  scheduled_posts: '/publisher',
}

export function UsageMeters({ meters, periodStart, loading }: { meters: Meter[] | undefined; periodStart?: Date; loading: boolean }) {
  return (
    <Card>
      <CardHeader>
        <div className="min-w-0">
          <CardTitle>Usage this period</CardTitle>
          <CardDescription>
            {periodStart ? `Since ${fmt.date(periodStart.toISOString())}. Monthly allowances reset on the 1st.` : 'Your plan allowances and what you’ve used.'}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
            {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24" />)}
          </div>
        ) : !meters?.length ? (
          <EmptyState compact icon={Radio} title="No usage yet" description="Connect a channel to start using your plan." action={<Link className="text-sm font-medium text-[#2b6cb0] hover:underline dark:text-accent" to="/channels">Connect a channel</Link>} />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
            {meters.map((m) => <MeterItem key={m.metric} meter={m} />)}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function MeterItem({ meter }: { meter: Meter }) {
  const { metric, used, limit } = meter
  const meta = METRIC_META[metric]
  const Icon = ICONS[metric]
  const level = meterLevel(used, limit)
  const unlimited = !Number.isFinite(limit)
  const pct = unlimited ? 0 : limit > 0 ? (used / limit) * 100 : used > 0 ? 100 : 0

  return (
    <li className={cn('rounded-xl border p-4', level === 'over' ? 'border-danger/50 bg-danger-soft/40' : level === 'warning' ? 'border-warning/60 bg-warning-soft/50' : 'border-border/70')}>
      <div className="flex items-start justify-between gap-2">
        <Link to={LINKS[metric]} className="inline-flex min-w-0 items-center gap-2 text-sm font-medium hover:underline">
          <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span>{meta.label}</span>
        </Link>
        {level === 'over' ? (
          <Badge variant="danger"><OctagonAlert aria-hidden /> {used > limit ? 'Over limit' : 'Limit reached'}</Badge>
        ) : level === 'warning' ? (
          <Badge variant="warning"><AlertTriangle aria-hidden /> {Math.round(pct)}% used</Badge>
        ) : (
          <Badge variant="muted"><CheckCircle2 aria-hidden /> {unlimited ? 'Unlimited' : `${Math.round(pct)}%`}</Badge>
        )}
      </div>
      <div className="mt-3 flex items-baseline gap-1">
        <span className="text-xl font-semibold tabular-nums">{fmt.number(used)}</span>
        <span className="text-sm text-muted-foreground">/ {formatLimit(limit)}</span>
      </div>
      <Progress
        value={unlimited ? 0 : pct}
        className="mt-2"
        indicatorClassName={level === 'over' ? 'bg-danger bg-none' : level === 'warning' ? 'bg-warning bg-none' : undefined}
      />
      <p className="mt-2 text-xs text-muted-foreground">
        {level === 'over'
          ? 'Upgrade to keep this running without interruption.'
          : level === 'warning'
            ? `${fmt.number(Math.max(0, limit - used))} left — consider upgrading.`
            : meta.unit}
      </p>
    </li>
  )
}
