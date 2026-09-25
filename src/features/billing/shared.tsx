// Shared billing bits: owner gate for controls, checkout/portal actions, status display.

import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react'
import type * as React from 'react'
import { useNavigate } from 'react-router-dom'
import type { PlanId, Subscription } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useInvoke } from '@/data/hooks'
import { Badge } from '@/components/ui/primitives'
import { Tooltip } from '@/components/ui/overlays'
import { permissionHint } from '@/lib/permissions'
import type { Interval } from './catalogue'

/** Wraps a control that needs billing.manage: shows the permission hint when disabled. */
export function OwnerGate({ children, className }: { children: React.ReactNode; className?: string }) {
  const { can } = useWorkspace()
  if (can('billing.manage')) return <>{children}</>
  return (
    <Tooltip content={permissionHint('billing.manage')}>
      <span tabIndex={0} className={className ?? 'inline-flex'}>{children}</span>
    </Tooltip>
  )
}

export function useCanManageBilling() {
  return useWorkspace().can('billing.manage')
}

/** Stripe Checkout / Billing Portal via the `billing` handler. Navigates to the returned URL. */
export function useBillingActions() {
  const navigate = useNavigate()
  const invoke = useInvoke<{ url: string }>('billing')
  const go = (url: string) => {
    if (/^https?:\/\//.test(url)) window.location.assign(url)
    else navigate(url)
  }
  return {
    pending: invoke.isPending,
    checkout: (plan: PlanId, interval: Interval, onDone?: () => void) =>
      invoke.mutate({ action: 'checkout', plan, interval }, { onSuccess: (r) => { onDone?.(); go(r.url) } }),
    portal: () => invoke.mutate({ action: 'portal' }, { onSuccess: (r) => go(r.url) }),
  }
}

const STATUS: Record<Subscription['status'], { label: string; icon: typeof CheckCircle2; variant: 'success' | 'info' | 'warning' | 'danger' }> = {
  active: { label: 'Active', icon: CheckCircle2, variant: 'success' },
  trialing: { label: 'Free trial', icon: Clock, variant: 'info' },
  past_due: { label: 'Payment past due', icon: AlertTriangle, variant: 'warning' },
  cancelled: { label: 'Cancelled', icon: XCircle, variant: 'danger' },
}

export function SubscriptionStatus({ status }: { status: Subscription['status'] }) {
  const s = STATUS[status]
  const Icon = s.icon
  return (
    <Badge variant={s.variant}>
      <Icon aria-hidden /> {s.label}
    </Badge>
  )
}
