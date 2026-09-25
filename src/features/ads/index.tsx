// Ads Manager module: /ads, /ads/leads, /ads/accounts, /ads/campaigns/:campaignId, /ads/new.

import { Plus, RefreshCw } from 'lucide-react'
import type * as React from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useWorkspace } from '@/app/session'
import { useInvoke } from '@/data/hooks'
import { PageHeader } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/overlays'
import { UnderlineTabs } from '@/components/ui/form-controls'
import { permissionHint } from '@/lib/permissions'
import { AdAccounts } from './Accounts'
import { CampaignDetail } from './CampaignDetail'
import { CreateWizard } from './CreateWizard'
import { AdsRangeProvider, useAdsRange } from './data'
import { LeadForms } from './LeadForms'
import { AdsOverview } from './Overview'
import { DateRangePicker } from './ui'

export default function AdsModule() {
  return (
    <AdsRangeProvider>
      <Routes>
        <Route index element={<AdsShell><AdsOverview /></AdsShell>} />
        <Route path="leads" element={<AdsShell><LeadForms /></AdsShell>} />
        <Route path="accounts" element={<AdsShell><AdAccounts /></AdsShell>} />
        <Route path="campaigns/:campaignId" element={<CampaignDetail />} />
        <Route path="new" element={<CreateWizard />} />
        <Route path="*" element={<Navigate to="/ads" replace />} />
      </Routes>
    </AdsRangeProvider>
  )
}

const TABS = [
  { value: '/ads', label: 'Campaigns' },
  { value: '/ads/leads', label: 'Lead forms' },
  { value: '/ads/accounts', label: 'Ad accounts' },
]

function AdsShell({ children }: { children: React.ReactNode }) {
  const { can } = useWorkspace()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { range, setRange } = useAdsRange()
  const sync = useInvoke<{ synced: number; date: string }>('ads-sync', { invalidate: ['ad_metrics_daily', 'ad_alerts', 'ad_campaigns'] })
  const canManage = can('ads.manage')
  const current = TABS.find((t) => t.value === pathname.replace(/\/$/, ''))?.value ?? '/ads'

  const syncBtn = (
    <Button variant="outline" size="sm" disabled={!canManage} loading={sync.isPending} onClick={() => sync.mutate({}, { onSuccess: (r) => toast.success(`Synced ${r.synced} active campaign${r.synced === 1 ? '' : 's'}`, { description: 'Today’s spend and leads are up to date. Alerts were re-checked.' }) })}>
      {!sync.isPending && <RefreshCw />} Sync now
    </Button>
  )
  const newBtn = <Button size="sm" disabled={!canManage} onClick={() => navigate('/ads/new')}><Plus /> New campaign</Button>

  return (
    <>
      <PageHeader
        title="Ads Manager"
        description="Every ad platform in one place — spend, leads and cost per lead across Meta, Google, TikTok and LinkedIn."
        actions={
          <>
            {current !== '/ads/leads' && <DateRangePicker value={range} onChange={setRange} />}
            {canManage ? syncBtn : <Tooltip content={permissionHint('ads.manage')}><span tabIndex={0}>{syncBtn}</span></Tooltip>}
            {canManage ? newBtn : <Tooltip content={permissionHint('ads.manage')}><span tabIndex={0}>{newBtn}</span></Tooltip>}
          </>
        }
      />
      <UnderlineTabs className="mb-6" tabs={TABS} value={current} onChange={(v) => navigate(v)} />
      {children}
    </>
  )
}
