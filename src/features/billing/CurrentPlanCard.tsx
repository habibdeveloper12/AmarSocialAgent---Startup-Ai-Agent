import { differenceInCalendarDays } from 'date-fns'
import { AlertTriangle, ArrowUpRight, CalendarDays, CreditCard, Sparkles, Users } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { Subscription } from '@shared/types.ts'
import { Button } from '@/components/ui/button'
import { Card, Skeleton } from '@/components/ui/primitives'
import { fmt } from '@/lib/utils'
import { intervalPrice, monthlyPrice, PLAN_BY_ID, priceLabel } from './catalogue'
import { OwnerGate, SubscriptionStatus, useBillingActions, useCanManageBilling } from './shared'

export function CurrentPlanCardSkeleton() {
  return (
    <Card className="p-5">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="mt-3 h-8 w-48" />
      <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}
      </div>
    </Card>
  )
}

export function CurrentPlanCard({ subscription, currency }: { subscription: Subscription; currency: string }) {
  const navigate = useNavigate()
  const canManage = useCanManageBilling()
  const { portal, pending } = useBillingActions()
  const plan = PLAN_BY_ID[subscription.plan]
  const interval = subscription.interval
  const days = differenceInCalendarDays(new Date(subscription.current_period_end), new Date())
  const renewLabel = subscription.status === 'trialing' ? 'Trial ends' : subscription.status === 'cancelled' ? 'Access ends' : 'Renews'

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-5 p-5 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Current plan</span>
            <SubscriptionStatus status={subscription.status} />
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-2xl font-semibold tracking-tight">{plan.name}</h2>
            <span className="text-lg font-semibold tabular-nums">{priceLabel(intervalPrice(plan, interval), currency)}</span>
            <span className="text-sm text-muted-foreground">
              per {interval === 'year' ? 'year' : 'month'}{interval === 'year' && ` (${fmt.currency(monthlyPrice(plan, 'year'), currency, 0)}/month)`} Â· ex. GST
            </span>
          </div>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">{plan.tagline}</p>
        </div>
        <div className="flex flex-wrap gap-2 md:justify-end">
          <OwnerGate>
            <Button variant="gradient" disabled={!canManage} onClick={() => navigate('/billing/plans')}>
              <Sparkles /> Change plan
            </Button>
          </OwnerGate>
          <OwnerGate>
            <Button variant="outline" disabled={!canManage} loading={pending} onClick={portal}>
              {!pending && <CreditCard />} Manage billing
            </Button>
          </OwnerGate>
        </div>
      </div>

      {subscription.status === 'past_due' && (
        <div role="alert" className="mx-5 mb-4 flex items-start gap-2 rounded-xl bg-warning-soft px-3 py-2.5 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <span><strong className="font-semibold">Your last payment failed.</strong> Update your payment method to avoid interruption to AI replies and publishing.</span>
        </div>
      )}

      <dl className="grid grid-cols-1 gap-px border-t border-border/60 bg-border/60 min-[420px]:grid-cols-3">
        <Stat icon={CalendarDays} label={renewLabel} value={fmt.date(subscription.current_period_end)} hint={days >= 0 ? `in ${days} day${days === 1 ? '' : 's'}` : 'Overdue'} />
        <Stat icon={Users} label="Seats" value={`${subscription.seats} seats`} hint={`${plan.limits.seats} included in ${plan.name}`} />
        <Stat icon={ArrowUpRight} label="Billing" value={interval === 'year' ? 'Annual' : 'Monthly'} hint={subscription.stripe_customer_id ? 'Card on file' : 'No payment method yet'} />
      </dl>
    </Card>
  )
}

function Stat({ icon: Icon, label, value, hint }: { icon: typeof Users; label: string; value: string; hint: string }) {
  return (
    <div className="flex items-start gap-3 bg-surface px-5 py-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground"><Icon className="size-4" aria-hidden /></span>
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="font-semibold">{value}</dd>
        <dd className="text-xs text-muted-foreground">{hint}</dd>
      </div>
    </div>
  )
}
