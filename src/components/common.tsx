// Shared page-level building blocks: PageHeader, EmptyState, KpiCard, StatusBadge, ErrorState, SectionSkeleton.

import { motion } from 'framer-motion'
import { AlertTriangle, ArrowDownRight, ArrowUpRight, type LucideIcon } from 'lucide-react'
import type * as React from 'react'
import { cn } from '@/lib/utils'
import { Button } from './ui/button'
import { Badge, Card, Skeleton, badgeVariants } from './ui/primitives'
import type { VariantProps } from 'class-variance-authority'

export function PageHeader({ title, description, actions, className, children }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; className?: string; children?: React.ReactNode }) {
  return (
    <div className={cn('mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

/** Friendly illustration: layered brand shapes with the module icon in the middle. */
function Illustration({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <div className="relative mx-auto mb-5 size-28">
      <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.4 }} className="absolute inset-0 rounded-[32px] bg-primary-soft" />
      <motion.div initial={{ rotate: -8, opacity: 0 }} animate={{ rotate: -8, opacity: 1 }} transition={{ delay: 0.1 }} className="absolute left-3 top-4 h-14 w-16 rounded-2xl border border-border bg-surface shadow-soft">
        <div className="m-2.5 h-1.5 w-8 rounded bg-neutral-brand/80" />
        <div className="mx-2.5 h-1.5 w-10 rounded bg-neutral-brand/60" />
      </motion.div>
      <motion.div initial={{ rotate: 8, opacity: 0 }} animate={{ rotate: 6, opacity: 1 }} transition={{ delay: 0.18 }} className="absolute bottom-3 right-2 h-12 w-14 rounded-2xl bg-accent-soft ring-1 ring-accent/30" />
      <motion.div initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.25, type: 'spring' }} className="absolute left-1/2 top-1/2 flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-2xl bg-brand-gradient text-dark shadow-lift">
        <Icon className="size-6" />
      </motion.div>
      <span className="absolute right-3 top-2 size-2.5 rounded-full bg-secondary" />
      <span className="absolute bottom-5 left-2 size-2 rounded-full bg-accent" />
    </div>
  )
}

export function EmptyState({ icon, title, description, action, className, compact }: { icon: LucideIcon; title: string; description?: React.ReactNode; action?: React.ReactNode; className?: string; compact?: boolean }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 text-center', compact ? 'py-8' : 'py-16', className)}>
      {compact ? <div className="mb-3 flex size-11 items-center justify-center rounded-xl bg-primary-soft text-foreground">{(() => { const I = icon; return <I className="size-5" /> })()}</div> : <Illustration icon={icon} />}
      <h3 className="text-base font-semibold">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-danger/30 bg-danger-soft px-6 py-10 text-center">
      <AlertTriangle className="mb-3 size-7 text-danger" />
      <p className="font-semibold">Something went wrong</p>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{error instanceof Error ? error.message : String(error)}</p>
      {onRetry && <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>Try again</Button>}
    </div>
  )
}

export function KpiCard({
  label, value, delta, deltaLabel = 'vs last period', icon: Icon, loading, invertDelta, hint, onClick,
}: {
  label: string
  value: React.ReactNode
  delta?: number | null
  deltaLabel?: string
  icon?: LucideIcon
  loading?: boolean
  /** true when a decrease is good (e.g. response time, CPL) */
  invertDelta?: boolean
  hint?: React.ReactNode
  onClick?: () => void
}) {
  const good = delta == null ? null : invertDelta ? delta <= 0 : delta >= 0
  const Comp = onClick ? 'button' : 'div'
  return (
    <Card className={cn('p-4 text-left', onClick && 'transition hover:-translate-y-0.5 hover:shadow-lift')}>
      <Comp onClick={onClick} className="block w-full text-left">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-muted-foreground">{label}</span>
          {Icon && (
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary-soft text-foreground">
              <Icon className="size-4" />
            </span>
          )}
        </div>
        {loading ? (
          <Skeleton className="mt-3 h-8 w-24" />
        ) : (
          <div className="mt-2 text-[26px] font-bold leading-tight tracking-tight tabular-nums">{value}</div>
        )}
        <div className="mt-1.5 flex min-h-5 items-center gap-1.5 text-xs">
          {delta != null && !loading && (
            <span className={cn('inline-flex items-center gap-0.5 font-semibold', good ? 'text-[#1f7a52] dark:text-[#7fd8ad]' : 'text-[#b3261e] dark:text-[#ff9b92]')}>
              {delta >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
              {Math.abs(delta * 100).toFixed(1)}%
            </span>
          )}
          <span className="text-muted-foreground">{delta != null ? deltaLabel : hint}</span>
        </div>
      </Comp>
    </Card>
  )
}

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>

const STATUS_MAP: Record<string, { label: string; variant: BadgeVariant }> = {
  // channels
  connected: { label: 'Connected', variant: 'success' },
  expiring: { label: 'Token expiring', variant: 'warning' },
  error: { label: 'Error', variant: 'danger' },
  disconnected: { label: 'Disconnected', variant: 'muted' },
  // posts
  draft: { label: 'Draft', variant: 'muted' },
  pending_approval: { label: 'Pending approval', variant: 'warning' },
  approved: { label: 'Approved', variant: 'info' },
  scheduled: { label: 'Scheduled', variant: 'primary' },
  published: { label: 'Published', variant: 'success' },
  failed: { label: 'Failed', variant: 'danger' },
  publishing: { label: 'Publishing', variant: 'info' },
  pending: { label: 'Pending', variant: 'muted' },
  // agents / campaigns
  active: { label: 'Active', variant: 'success' },
  paused: { label: 'Paused', variant: 'warning' },
  running: { label: 'Running', variant: 'success' },
  completed: { label: 'Completed', variant: 'muted' },
  ended: { label: 'Ended', variant: 'muted' },
  rejected: { label: 'Rejected', variant: 'danger' },
  in_review: { label: 'In review', variant: 'info' },
  // conversations
  open: { label: 'Open', variant: 'info' },
  snoozed: { label: 'Snoozed', variant: 'warning' },
  closed: { label: 'Closed', variant: 'muted' },
  // leads
  new: { label: 'New', variant: 'info' },
  contacted: { label: 'Contacted', variant: 'primary' },
  qualified: { label: 'Qualified', variant: 'success' },
  unqualified: { label: 'Unqualified', variant: 'muted' },
  customer: { label: 'Customer', variant: 'success' },
  lost: { label: 'Lost', variant: 'danger' },
  // calls
  missed: { label: 'Missed', variant: 'danger' },
  voicemail: { label: 'Voicemail', variant: 'warning' },
  in_progress: { label: 'In progress', variant: 'info' },
  ringing: { label: 'Ringing', variant: 'info' },
  // integrations / invoices
  paid: { label: 'Paid', variant: 'success' },
  trialing: { label: 'Trial', variant: 'info' },
  invited: { label: 'Invited', variant: 'warning' },
  suspended: { label: 'Suspended', variant: 'danger' },
}

export function StatusBadge({ status, className, label }: { status: string; className?: string; label?: string }) {
  const s = STATUS_MAP[status] ?? { label: status.replace(/_/g, ' '), variant: 'muted' as BadgeVariant }
  return (
    <Badge variant={s.variant} className={cn('capitalize-first', className)}>
      <span className="size-1.5 rounded-full bg-current opacity-80" />
      {label ?? s.label}
    </Badge>
  )
}

export function ListSkeleton({ rows = 6, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-3', className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function CardGridSkeleton({ count = 6, className }: { count?: number; className?: string }) {
  return (
    <div className={cn('grid gap-4 sm:grid-cols-2 xl:grid-cols-3', className)}>
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} className="space-y-3 p-5">
          <div className="flex items-center gap-3">
            <Skeleton className="size-10" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-8 w-28" />
        </Card>
      ))}
    </div>
  )
}

export function SimpleStat({ label, value, className }: { label: string; value: React.ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-xl bg-muted/70 px-3 py-2.5', className)}>
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-base font-semibold tabular-nums">{value}</div>
    </div>
  )
}
