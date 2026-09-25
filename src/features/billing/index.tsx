// Billing module: /billing (overview), /billing/plans, /billing/invoices.
// Handles returns from the payment provider: ?checkout=success&plan=… and ?portal=1.

import { CheckCircle2, CreditCard, Sparkles, X } from 'lucide-react'
import type * as React from 'react'
import { useEffect, useRef } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import type { PlanId } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { EmptyState, ErrorState, PageHeader } from '@/components/common'
import { Button } from '@/components/ui/button'
import { UnderlineTabs } from '@/components/ui/form-controls'
import { CurrentPlanCard, CurrentPlanCardSkeleton } from './CurrentPlanCard'
import { InvoicesCard } from './Invoices'
import { PLAN_BY_ID } from './catalogue'
import { PlansPage } from './Plans'
import { PortalSheet } from './PortalSheet'
import { OwnerGate, useBillingActions, useCanManageBilling } from './shared'
import { UsageChart } from './UsageChart'
import { UsageMeters } from './UsageMeters'
import { useSubscription, useUsage } from './useBillingData'

export default function BillingModule() {
  return (
    <Routes>
      <Route index element={<BillingShell><Overview /></BillingShell>} />
      <Route path="plans" element={<BillingShell><PlansPage /></BillingShell>} />
      <Route path="invoices" element={<BillingShell><InvoicesCard /></BillingShell>} />
      <Route path="*" element={<Navigate to="/billing" replace />} />
    </Routes>
  )
}

const TABS = [
  { value: '/billing', label: 'Overview' },
  { value: '/billing/plans', label: 'Plans' },
  { value: '/billing/invoices', label: 'Invoices' },
]

function BillingShell({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [params, setParams] = useSearchParams()
  const { subscription } = useSubscription()
  const canManage = useCanManageBilling()
  const { portal, pending } = useBillingActions()
  const current = TABS.find((t) => t.value === pathname.replace(/\/$/, ''))?.value ?? '/billing'

  const checkoutPlan = params.get('checkout') === 'success' ? (params.get('plan') as PlanId | null) : null
  const checkoutPlanName = checkoutPlan && checkoutPlan in PLAN_BY_ID ? PLAN_BY_ID[checkoutPlan].name : null
  const portalOpen = params.get('portal') === '1'

  // Toast once per return from checkout.
  const toasted = useRef<string | null>(null)
  useEffect(() => {
    if (params.get('checkout') !== 'success') return
    const key = params.toString()
    if (toasted.current === key) return
    toasted.current = key
    toast.success(checkoutPlanName ? `You’re moving to ${checkoutPlanName}` : 'Payment confirmed', { description: 'Thanks! Your plan will update shortly.' })
  }, [params, checkoutPlanName])

  const clearParams = (...keys: string[]) => {
    const next = new URLSearchParams(params)
    keys.forEach((k) => next.delete(k))
    setParams(next, { replace: true })
  }

  const manageBtn = (
    <Button variant="outline" size="sm" disabled={!canManage} loading={pending} onClick={portal}>
      {!pending && <CreditCard />} Manage billing
    </Button>
  )

  return (
    <>
      <PageHeader
        title="Billing"
        description="Your plan, usage and invoices. Prices in AUD, ex. GST."
        actions={current !== '/billing' ? <OwnerGate>{manageBtn}</OwnerGate> : undefined}
      />
      {params.get('checkout') === 'success' && (
        <div role="status" className="mb-5 flex items-start gap-3 rounded-xl border border-success/40 bg-success-soft px-4 py-3 text-sm">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Payment confirmed{checkoutPlanName ? ` — welcome to ${checkoutPlanName}` : ''}.</p>
            <p className="text-muted-foreground">Your plan will update shortly. New limits apply as soon as our payment provider confirms the change — usually within a minute.</p>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={() => clearParams('checkout', 'plan')}><X /></Button>
        </div>
      )}
      <UnderlineTabs className="mb-6" tabs={TABS} value={current} onChange={(v) => navigate({ pathname: v, search: params.toString() ? `?${params}` : '' })} />
      {children}
      <PortalSheet open={portalOpen} onClose={() => clearParams('portal')} subscription={subscription} />
    </>
  )
}

function Overview() {
  const navigate = useNavigate()
  const { workspace } = useWorkspace()
  const canManage = useCanManageBilling()
  const { subscription, isLoading, error, refetch } = useSubscription()
  const usage = useUsage()

  if (error) return <ErrorState error={error} onRetry={() => refetch()} />

  return (
    <div className="space-y-6">
      {isLoading ? (
        <CurrentPlanCardSkeleton />
      ) : subscription ? (
        <CurrentPlanCard subscription={subscription} currency={workspace?.currency ?? 'AUD'} />
      ) : (
        <EmptyState
          icon={Sparkles}
          title="No active plan"
          description="Choose a plan to unlock AI agents, voice minutes and scheduled publishing. Every plan starts with a 14-day free trial."
          action={
            <OwnerGate>
              <Button variant="gradient" disabled={!canManage} onClick={() => navigate('/billing/plans')}>Compare plans</Button>
            </OwnerGate>
          }
        />
      )}
      {(isLoading || subscription) && (
        <>
          <UsageMeters meters={usage.data?.meters} periodStart={usage.data?.periodStart} loading={usage.loading} />
          <UsageChart series={usage.data?.series} limits={usage.data?.limits} loading={usage.loading} />
        </>
      )}
      <InvoicesCard limit={5} />
    </div>
  )
}
