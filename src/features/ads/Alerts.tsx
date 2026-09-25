// Unresolved ad alerts (spend spike, CPL above target, rejected ad, budget depleted).

import { AnimatePresence, motion } from 'framer-motion'
import { AlertOctagon, AlertTriangle, Check, Info, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import type { AdAlert, AdCampaign } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useList, useUpdate } from '@/data/hooks'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle, Skeleton } from '@/components/ui/primitives'
import { Tooltip } from '@/components/ui/overlays'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt } from '@/lib/utils'

const SEVERITY: Record<AdAlert['severity'], { label: string; icon: LucideIcon; cls: string }> = {
  critical: { label: 'Critical', icon: AlertOctagon, cls: 'bg-danger-soft text-[#a3271e] dark:text-[#ff9b92]' },
  warning: { label: 'Warning', icon: AlertTriangle, cls: 'bg-warning-soft text-[#7a5500] dark:text-[#f5cf6e]' },
  info: { label: 'Info', icon: Info, cls: 'bg-accent-soft text-[#245e93] dark:text-accent' },
}

const TYPE_LABEL: Record<AdAlert['type'], string> = {
  spend_spike: 'Spend spike',
  cpl_above_target: 'CPL above target',
  ad_rejected: 'Ad rejected',
  budget_depleted: 'Budget depleted',
}

export function AdAlerts({ campaigns, campaignId }: { campaigns: AdCampaign[]; campaignId?: string }) {
  const { can } = useWorkspace()
  const alerts = useList('ad_alerts', { order: [{ column: 'created_at', ascending: false }] })
  const update = useUpdate('ad_alerts')
  const open = (alerts.data ?? []).filter((a) => !a.resolved && (!campaignId || a.campaign_id === campaignId))
  const byId = new Map(campaigns.map((c) => [c.id, c]))
  if (alerts.isLoading) return <Skeleton className="h-28 w-full" />
  if (!open.length) return null
  const canResolve = can('ads.manage')
  return (
    <Card>
      <CardHeader className="pb-2">
        <div>
          <CardTitle>Alerts</CardTitle>
          <CardDescription>{open.length} unresolved · checked on every sync</CardDescription>
        </div>
      </CardHeader>
      <ul className="divide-y divide-border/60 px-2 pb-2">
        <AnimatePresence initial={false}>
          {open.map((a) => {
            const s = SEVERITY[a.severity]
            const camp = a.campaign_id ? byId.get(a.campaign_id) : undefined
            const Icon = s.icon
            const btn = (
              <Button
                variant="outline" size="sm" disabled={!canResolve}
                onClick={() => update.mutate({ id: a.id, patch: { resolved: true } }, { onSuccess: () => toast.success('Alert resolved') })}
              >
                <Check /> Resolve
              </Button>
            )
            return (
              <motion.li key={a.id} layout initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 24, height: 0 }} className="flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center">
                <span className={cn('inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-semibold', s.cls)}>
                  <Icon className="size-3.5" /> {s.label}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{TYPE_LABEL[a.type]}</div>
                  <p className="text-[13px] text-muted-foreground">{a.message}</p>
                  <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                    <span>{fmt.relative(a.created_at)}</span>
                    {camp && !campaignId && <Link to={`/ads/campaigns/${camp.id}`} className="font-medium text-[#2b6cb0] hover:underline dark:text-accent">View “{camp.name}”</Link>}
                  </div>
                </div>
                {canResolve ? btn : <Tooltip content={permissionHint('ads.manage')}><span tabIndex={0} className="w-fit">{btn}</span></Tooltip>}
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
    </Card>
  )
}
