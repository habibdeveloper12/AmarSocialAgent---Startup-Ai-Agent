// Ads module state (shared date range) and data hooks.

import { createContext, useContext, useMemo, type ReactNode } from 'react'
import type { AdCampaign } from '@shared/types.ts'
import { useInvoke, useList } from '@/data/hooks'
import { aggregateByCampaign, derive, emptyAgg, previousRange, type Derived } from './lib'
import { useRangeState, type RangeState } from './ui'

interface Ctx {
  range: RangeState
  setRange: (r: RangeState) => void
}
const RangeCtx = createContext<Ctx | null>(null)

export function AdsRangeProvider({ children }: { children: ReactNode }) {
  const [range, setRange] = useRangeState(30)
  return <RangeCtx.Provider value={{ range, setRange }}>{children}</RangeCtx.Provider>
}

export function useAdsRange() {
  const c = useContext(RangeCtx)
  if (!c) throw new Error('useAdsRange outside AdsRangeProvider')
  return c
}

export type CampaignRow = AdCampaign & Derived & { accountName: string }

/** Campaigns joined with their metrics aggregated over the range (and the previous period). */
export function useCampaignRows(range: RangeState['range']) {
  const campaigns = useList('ad_campaigns', { order: [{ column: 'created_at', ascending: false }] })
  const metrics = useList('ad_metrics_daily')
  const accounts = useList('ad_accounts')
  const rows = useMemo<CampaignRow[]>(() => {
    const agg = aggregateByCampaign(metrics.data ?? [], range)
    const acc = new Map((accounts.data ?? []).map((a) => [a.id, a.name]))
    return (campaigns.data ?? []).map((c) => ({ ...c, ...derive(agg.get(c.id) ?? emptyAgg()), id: c.id, accountName: acc.get(c.ad_account_id) ?? '—' }))
  }, [campaigns.data, metrics.data, accounts.data, range])
  const prevAgg = useMemo(() => aggregateByCampaign(metrics.data ?? [], previousRange(range)), [metrics.data, range])
  return {
    rows,
    prevAgg,
    campaigns: campaigns.data ?? [],
    metrics: metrics.data ?? [],
    accounts: accounts.data ?? [],
    isLoading: campaigns.isLoading || metrics.isLoading || accounts.isLoading,
    error: campaigns.error ?? metrics.error ?? accounts.error,
    refetch: () => { campaigns.refetch(); metrics.refetch(); accounts.refetch() },
  }
}

export function useCampaignAction() {
  return useInvoke<AdCampaign, { campaignId: string; action: 'pause' | 'resume' | 'budget'; budget?: number }>('ads-action', {
    invalidate: ['ad_campaigns'],
  })
}
