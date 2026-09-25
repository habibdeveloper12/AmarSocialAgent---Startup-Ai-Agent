// Campaign actions: pause/resume, edit budget dialog, duplicate as draft.

import { Copy, Eye, MoreHorizontal, Pause, Pencil, Play } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import type { AdCampaign } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useInsert, useList } from '@/data/hooks'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Tooltip } from '@/components/ui/overlays'
import { Field, Input } from '@/components/ui/primitives'
import { Slider } from '@/components/ui/form-controls'
import { permissionHint } from '@/lib/permissions'
import { useCampaignAction } from './data'
import { money } from './lib'

export function BudgetDialog({ campaign, open, onOpenChange }: { campaign: AdCampaign | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [value, setValue] = useState<number>(campaign?.daily_budget ?? 50)
  const [lastId, setLastId] = useState<string | null>(null)
  if (campaign && campaign.id !== lastId) {
    setLastId(campaign.id)
    setValue(campaign.daily_budget)
  }
  const action = useCampaignAction()
  const valid = Number.isFinite(value) && value >= 5 && value <= 5000
  const change = campaign ? (value - campaign.daily_budget) / (campaign.daily_budget || 1) : 0
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" title="Edit daily budget" description={campaign?.name}>
        <DialogBody>
          <Field label="Daily budget (AUD)" htmlFor="budget-input" hint="Minimum $5, maximum $5,000 per day. Changes apply on the ad platform within a few minutes.">
            <Input id="budget-input" type="number" min={5} max={5000} step={1} value={Number.isFinite(value) ? value : ''} onChange={(e) => setValue(e.target.valueAsNumber)} />
          </Field>
          <Slider aria-label="Daily budget" min={5} max={Math.max(500, campaign?.daily_budget ?? 0)} step={5} value={[Number.isFinite(value) ? Math.min(value, 500) : 5]} onValueChange={([v]) => setValue(v)} />
          {campaign && valid && value !== campaign.daily_budget && (
            <p className="rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
              {money(campaign.daily_budget)} → <span className="font-semibold text-foreground">{money(value)}</span> per day ({change > 0 ? '+' : ''}{Math.round(change * 100)}%). Estimated monthly spend {money(value * 30.4)}.
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={!valid || !campaign || value === campaign.daily_budget}
            loading={action.isPending}
            onClick={() => campaign && action.mutate({ campaignId: campaign.id, action: 'budget', budget: Math.round(value) }, {
              onSuccess: () => { toast.success(`Budget for “${campaign.name}” set to ${money(value)}/day`); onOpenChange(false) },
            })}
          >
            Save budget
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Duplicates a campaign (with its ad sets and ads) as a draft. */
export function useDuplicateCampaign() {
  const insertCampaign = useInsert('ad_campaigns')
  const insertSets = useInsert('ad_sets')
  const insertAds = useInsert('ads')
  const sets = useList('ad_sets')
  const ads = useList('ads')
  const [pending, setPending] = useState(false)
  const run = async (c: AdCampaign) => {
    setPending(true)
    try {
      const { id: _id, created_at: _ca, workspace_id: _w, ...rest } = c
      const [copy] = await insertCampaign.mutateAsync({ ...rest, name: `${c.name} (copy)`, status: 'draft', start_date: new Date().toISOString().slice(0, 10), end_date: null, audience: { ...c.audience } } as Partial<AdCampaign>)
      const zero = { spend: 0, impressions: 0, clicks: 0, leads: 0, revenue: 0 }
      for (const s of (sets.data ?? []).filter((x) => x.campaign_id === c.id)) {
        const [ns] = await insertSets.mutateAsync({ campaign_id: copy.id, name: s.name, status: 'draft', daily_budget: s.daily_budget, audience_summary: s.audience_summary, totals: zero })
        const setAds = (ads.data ?? []).filter((a) => a.ad_set_id === s.id)
        if (setAds.length) await insertAds.mutateAsync(setAds.map((a) => ({ campaign_id: copy.id, ad_set_id: ns.id, name: a.name, status: 'draft' as const, creative: { ...a.creative }, rejection_reason: null, totals: zero })))
      }
      toast.success(`Duplicated as “${copy.name}”`, { description: 'The copy is a draft — review it before publishing.' })
      return copy
    } finally {
      setPending(false)
    }
  }
  return { run, pending }
}

export function CampaignActionsMenu({ campaign, onEditBudget, align = 'end' }: { campaign: AdCampaign; onEditBudget: (c: AdCampaign) => void; align?: 'start' | 'end' }) {
  const { can } = useWorkspace()
  const navigate = useNavigate()
  const action = useCampaignAction()
  const dup = useDuplicateCampaign()
  const canManage = can('ads.manage')
  const canToggle = campaign.status === 'active' || campaign.status === 'paused'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${campaign.name}`} onClick={(e) => e.stopPropagation()}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onSelect={() => navigate(`/ads/campaigns/${campaign.id}`)}><Eye /> View details</DropdownMenuItem>
        <DropdownMenuSeparator />
        {!canManage && <div className="px-2.5 pb-1 pt-0.5 text-[11px] text-muted-foreground">{permissionHint('ads.manage')}</div>}
        <DropdownMenuItem
          disabled={!canManage || !canToggle || action.isPending}
          onSelect={() => action.mutate({ campaignId: campaign.id, action: campaign.status === 'active' ? 'pause' : 'resume' }, {
            onSuccess: (c) => toast.success(`“${campaign.name}” ${c?.status === 'paused' ? 'paused' : 'resumed'}`),
          })}
        >
          {campaign.status === 'active' ? <><Pause /> Pause campaign</> : <><Play /> Resume campaign</>}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!canManage} onSelect={() => onEditBudget(campaign)}><Pencil /> Edit budget</DropdownMenuItem>
        <DropdownMenuItem disabled={!canManage || dup.pending} onSelect={() => dup.run(campaign)}><Copy /> Duplicate as draft</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function PauseResumeButton({ campaign }: { campaign: AdCampaign }) {
  const { can } = useWorkspace()
  const action = useCampaignAction()
  const canToggle = campaign.status === 'active' || campaign.status === 'paused'
  const btn = (
    <Button
      variant="outline"
      size="sm"
      disabled={!can('ads.manage') || !canToggle}
      loading={action.isPending}
      onClick={() => action.mutate({ campaignId: campaign.id, action: campaign.status === 'active' ? 'pause' : 'resume' }, {
        onSuccess: (c) => toast.success(`“${campaign.name}” ${c?.status === 'paused' ? 'paused' : 'resumed'}`),
      })}
    >
      {campaign.status === 'active' ? <><Pause /> Pause</> : <><Play /> Resume</>}
    </Button>
  )
  if (!can('ads.manage')) return <Tooltip content={permissionHint('ads.manage')}><span tabIndex={0}>{btn}</span></Tooltip>
  if (!canToggle) return <Tooltip content={`A campaign that is ${campaign.status.replace('_', ' ')} can’t be paused or resumed`}><span tabIndex={0}>{btn}</span></Tooltip>
  return btn
}
