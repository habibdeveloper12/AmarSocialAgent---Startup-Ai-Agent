import { ArrowDownRight, ArrowUpRight, Check, Minus, Sparkles } from 'lucide-react'
import { Fragment, useState } from 'react'
import type { PlanId, Subscription } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { CardGridSkeleton, EmptyState, ErrorState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Badge, Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/primitives'
import { cn, fmt } from '@/lib/utils'
import {
  ANNUAL_DISCOUNT, FEATURE_GROUPS, formatLimit, intervalPrice, METRIC_META, METRIC_ORDER, monthlyPrice, PLAN_BY_ID, PLAN_RANK, PLANS, priceLabel,
  type Interval, type PlanDef,
} from './catalogue'
import { OwnerGate, useBillingActions, useCanManageBilling } from './shared'
import { useSubscription, useUsage } from './useBillingData'

export function PlansPage() {
  const { subscription, isLoading, error, refetch } = useSubscription()
  const [chosen, setChosen] = useState<Interval | null>(null)
  const interval: Interval = chosen ?? subscription?.interval ?? 'month'
  const [target, setTarget] = useState<PlanDef | null>(null)

  if (isLoading) return <CardGridSkeleton count={4} className="lg:grid-cols-4" />
  if (error) return <ErrorState error={error} onRetry={() => refetch()} />

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Choose a plan</h2>
          <p className="text-sm text-muted-foreground">All prices in AUD, ex. GST. Change or cancel any time — upgrades are prorated.</p>
        </div>
        <div className="flex items-center gap-2">
          <Segmented
            value={interval}
            onChange={setChosen}
            options={[{ value: 'month', label: 'Monthly' }, { value: 'year', label: 'Annual' }]}
          />
          <Badge variant="success">Save {Math.round(ANNUAL_DISCOUNT * 100)}%</Badge>
        </div>
      </div>

      {!subscription && (
        <EmptyState compact icon={Sparkles} title="No subscription yet" description="Pick a plan below — Starter is free." />
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {PLANS.map((p) => (
          <PlanCard key={p.id} plan={p} interval={interval} subscription={subscription} onSelect={() => setTarget(p)} />
        ))}
      </div>

      <FeatureMatrix current={subscription?.plan} />

      <ConfirmChangeDialog plan={target} interval={interval} subscription={subscription} onClose={() => setTarget(null)} />
    </div>
  )
}

function PlanCard({ plan, interval, subscription, onSelect }: { plan: PlanDef; interval: Interval; subscription: Subscription | null; onSelect: () => void }) {
  const { workspace } = useWorkspace()
  const canManage = useCanManageBilling()
  const currency = workspace?.currency ?? 'AUD'
  const isCurrent = subscription?.plan === plan.id && subscription.interval === interval
  const isCurrentPlan = subscription?.plan === plan.id
  const direction = !subscription ? 'start' : PLAN_RANK[plan.id] > PLAN_RANK[subscription.plan] ? 'up' : PLAN_RANK[plan.id] < PLAN_RANK[subscription.plan] ? 'down' : 'switch'
  const cta = isCurrent ? 'Current plan' : direction === 'up' ? `Upgrade to ${plan.name}` : direction === 'down' ? `Downgrade to ${plan.name}` : direction === 'switch' ? `Switch to ${interval === 'year' ? 'annual' : 'monthly'}` : `Start with ${plan.name}`

  return (
    <Card className={cn('relative flex flex-col p-5', isCurrentPlan && 'ring-2 ring-primary', plan.popular && !isCurrentPlan && 'ring-1 ring-accent')}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold">{plan.name}</h3>
        {isCurrentPlan ? <Badge variant="primary"><Check aria-hidden /> Current</Badge> : plan.popular ? <Badge variant="accent">Most popular</Badge> : null}
      </div>
      <p className="mt-1 min-h-[3.75rem] text-sm text-muted-foreground">{plan.tagline}</p>
      <div className="mt-4 flex items-baseline gap-1">
        <span className="text-3xl font-semibold tracking-tight tabular-nums">{priceLabel(monthlyPrice(plan, interval), currency)}</span>
        {plan.monthly > 0 && <span className="text-sm text-muted-foreground">/month</span>}
      </div>
      <p className="mt-0.5 h-5 text-xs text-muted-foreground">
        {plan.monthly === 0 ? 'No credit card needed' : interval === 'year' ? <>Billed {fmt.currency(intervalPrice(plan, 'year'), currency, 0)} yearly · <s>{fmt.currency(plan.monthly * 12, currency, 0)}</s></> : 'Billed monthly'}
      </p>

      <ul className="mt-4 space-y-2 border-t border-border/60 pt-4 text-sm">
        {METRIC_ORDER.map((m) => (
          <li key={m} className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">{METRIC_META[m].short}</span>
            <span className="font-medium tabular-nums">{formatLimit(plan.limits[m])}</span>
          </li>
        ))}
      </ul>

      <div className="mt-auto pt-5">
        {isCurrent ? (
          <Button variant="soft" className="w-full" disabled>
            <Check /> Current plan
          </Button>
        ) : (
          <OwnerGate className="flex w-full">
            <Button
              className="w-full"
              variant={direction === 'up' || direction === 'start' ? 'gradient' : 'outline'}
              disabled={!canManage}
              onClick={onSelect}
            >
              {direction === 'up' && <ArrowUpRight />}
              {direction === 'down' && <ArrowDownRight />}
              {cta}
            </Button>
          </OwnerGate>
        )}
      </div>
    </Card>
  )
}

function Cell({ value }: { value: boolean | string }) {
  if (value === true) return <><Check className="mx-auto size-4 text-success" aria-hidden /><span className="sr-only">Included</span></>
  if (value === false) return <><Minus className="mx-auto size-4 text-muted-foreground/60" aria-hidden /><span className="sr-only">Not included</span></>
  return <span className="text-xs font-medium">{value}</span>
}

function FeatureMatrix({ current }: { current: PlanId | undefined }) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Compare features</CardTitle>
          <CardDescription>Everything included in each plan.</CardDescription>
        </div>
      </CardHeader>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-y border-border/60">
              <th scope="col" className="w-[34%] px-5 py-3 text-left text-xs font-medium text-muted-foreground">Feature</th>
              {PLANS.map((p) => (
                <th key={p.id} scope="col" className={cn('px-3 py-3 text-center font-semibold', current === p.id && 'bg-primary-soft')}>
                  {p.name}
                  {current === p.id && <span className="block text-[11px] font-medium text-muted-foreground">Your plan</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="bg-muted/50"><th scope="colgroup" colSpan={5} className="px-5 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">Limits</th></tr>
            {METRIC_ORDER.map((m) => (
              <tr key={m} className="border-b border-border/40">
                <th scope="row" className="px-5 py-2.5 text-left font-normal">{METRIC_META[m].label}</th>
                {PLANS.map((p) => (
                  <td key={p.id} className={cn('px-3 py-2.5 text-center font-medium tabular-nums', current === p.id && 'bg-primary-soft/60')}>{formatLimit(p.limits[m])}</td>
                ))}
              </tr>
            ))}
            {FEATURE_GROUPS.map((g) => (
              <Fragment key={g.group}>
                <tr className="bg-muted/50"><th scope="colgroup" colSpan={5} className="px-5 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.group}</th></tr>
                {g.rows.map((r) => (
                  <tr key={r.label} className="border-b border-border/40 last:border-0">
                    <th scope="row" className="px-5 py-2.5 text-left font-normal">{r.label}</th>
                    {r.values.map((v, i) => (
                      <td key={PLANS[i].id} className={cn('px-3 py-2.5 text-center', current === PLANS[i].id && 'bg-primary-soft/60')}><Cell value={v} /></td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function ConfirmChangeDialog({ plan, interval, subscription, onClose }: { plan: PlanDef | null; interval: Interval; subscription: Subscription | null; onClose: () => void }) {
  const { workspace } = useWorkspace()
  const { checkout, pending } = useBillingActions()
  const usage = useUsage()
  const currency = workspace?.currency ?? 'AUD'
  const from = subscription ? PLAN_BY_ID[subscription.plan] : null
  const isDowngrade = !!(plan && from && PLAN_RANK[plan.id] < PLAN_RANK[from.id])
  const isUpgrade = !!(plan && from && PLAN_RANK[plan.id] > PLAN_RANK[from.id])
  const overLimits = plan && usage.data ? usage.data.meters.filter((m) => m.metric !== 'seats' && m.used > plan.limits[m.metric]) : []

  return (
    <Dialog open={!!plan} onOpenChange={(o) => !o && onClose()}>
      {plan && (
        <DialogContent
          size="sm"
          title={isDowngrade ? `Downgrade to ${plan.name}?` : isUpgrade ? `Upgrade to ${plan.name}?` : `Switch to ${plan.name}`}
          description={`You’ll be taken to our secure payment page to confirm. Billed ${interval === 'year' ? 'annually' : 'monthly'}.`}
        >
          <DialogBody>
            <div className="rounded-xl border border-border/70 p-4 text-sm">
              {from && (
                <div className="flex justify-between gap-3 text-muted-foreground">
                  <span>Current: {from.name} ({subscription!.interval === 'year' ? 'annual' : 'monthly'})</span>
                  <span className="tabular-nums">{priceLabel(intervalPrice(from, subscription!.interval), currency)}</span>
                </div>
              )}
              <div className="mt-1 flex justify-between gap-3 font-semibold">
                <span>New: {plan.name} ({interval === 'year' ? 'annual' : 'monthly'})</span>
                <span className="tabular-nums">{priceLabel(intervalPrice(plan, interval), currency)}</span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {isDowngrade
                  ? 'Your downgrade takes effect at the end of the current billing period.'
                  : 'Upgrades apply immediately; you’ll only pay the prorated difference for this period.'}
              </p>
            </div>
            {isDowngrade && overLimits.length > 0 && (
              <div role="alert" className="rounded-xl bg-warning-soft p-3 text-sm">
                <p className="font-semibold">You’re currently above {plan.name} limits</p>
                <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                  {overLimits.map((m) => (
                    <li key={m.metric}>{METRIC_META[m.metric].label}: {fmt.number(m.used)} used, {formatLimit(plan.limits[m.metric])} allowed</li>
                  ))}
                </ul>
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button variant={isDowngrade ? 'outline' : 'gradient'} loading={pending} onClick={() => checkout(plan.id, interval, onClose)}>
              Continue to payment
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  )
}
