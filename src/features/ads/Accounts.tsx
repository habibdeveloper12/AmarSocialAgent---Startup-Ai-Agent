// /ads/accounts — connected ad accounts per platform and the connect flow.

import { motion } from 'framer-motion'
import { Check, Link2, Loader2, Plus, ShieldCheck } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { AD_PLATFORMS, type AdPlatform } from '@shared/channels.ts'
import type { AdAccount } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useInvoke } from '@/data/hooks'
import { ErrorState, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter, Tooltip } from '@/components/ui/overlays'
import { Card, Skeleton } from '@/components/ui/primitives'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt } from '@/lib/utils'
import { useAdsRange, useCampaignRows } from './data'
import { derive, money, money2, PLATFORM_ORDER, sumAgg } from './lib'
import { PlatformIcon } from './ui'

const BLURB: Record<AdPlatform, string> = {
  meta: 'Facebook and Instagram ads, instant lead forms and Click-to-Message campaigns.',
  google: 'Search, Performance Max and local campaigns with call tracking.',
  tiktok: 'In-feed video ads and TikTok instant forms.',
  linkedin: 'Sponsored content and Lead Gen Forms for B2B audiences.',
}

export function AdAccounts() {
  const { can } = useWorkspace()
  const { range } = useAdsRange()
  const { accounts, rows, isLoading, error, refetch } = useCampaignRows(range.range)
  const [connecting, setConnecting] = useState<AdPlatform | null>(null)
  const stats = useMemo(() => new Map(accounts.map((a) => [a.id, { campaigns: rows.filter((r) => r.ad_account_id === a.id), ...derive(sumAgg(rows.filter((r) => r.ad_account_id === a.id))) }])), [accounts, rows])
  if (error) return <ErrorState error={error} onRetry={refetch} />
  const canConnect = can('ads.connect')

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 rounded-xl bg-accent-soft px-4 py-3 text-sm">
        <ShieldCheck className="size-4 shrink-0" />
        <span>Tokens are encrypted and stored server-side. We only request permission to read performance and manage campaigns you choose.</span>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {PLATFORM_ORDER.map((p, i) => {
          const list = accounts.filter((a) => a.platform === p)
          const connectBtn = (
            <Button size="sm" variant={list.length ? 'outline' : 'default'} disabled={!canConnect} onClick={() => setConnecting(p)}>
              {list.length ? <><Plus /> Add account</> : <><Link2 /> Connect</>}
            </Button>
          )
          return (
            <motion.div key={p} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <Card className="h-full p-5">
                <div className="flex items-start gap-3">
                  <PlatformIcon platform={p} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{AD_PLATFORMS[p].label}</div>
                    <p className="text-[13px] text-muted-foreground">{BLURB[p]}</p>
                  </div>
                  {canConnect ? connectBtn : <Tooltip content={permissionHint('ads.connect')}><span tabIndex={0}>{connectBtn}</span></Tooltip>}
                </div>
                <div className="mt-4 space-y-2">
                  {isLoading ? <Skeleton className="h-16" /> : !list.length ? (
                    <div className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">Not connected</div>
                  ) : list.map((a) => {
                    const s = stats.get(a.id)
                    return (
                      <div key={a.id} className="rounded-xl border border-border/70 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium">{a.name}</div>
                            <div className="text-xs text-muted-foreground">{a.external_id} · {a.currency} · connected {fmt.relative(a.connected_at)}</div>
                          </div>
                          <StatusBadge status={a.status} />
                        </div>
                        <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                          {[
                            ['Campaigns', String(s?.campaigns.length ?? 0)],
                            ['Spend', money(s?.spend ?? 0)],
                            ['Leads', fmt.number(s?.leads ?? 0)],
                            ['CPL / target', `${s?.leads ? money2(s.cpl) : '—'} / ${money(a.cpl_target)}`],
                          ].map(([l, v]) => (
                            <div key={l} className="rounded-lg bg-muted/60 px-1 py-1.5">
                              <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{l}</div>
                              <div className={cn('text-[13px] font-semibold tabular-nums', l === 'CPL / target' && s?.leads && s.cpl > a.cpl_target && 'text-[#a3271e] dark:text-[#ff9b92]')}>{v}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </Card>
            </motion.div>
          )
        })}
      </div>
      <ConnectDialog platform={connecting} onClose={() => setConnecting(null)} existing={accounts} />
    </div>
  )
}

function ConnectDialog({ platform, onClose, existing }: { platform: AdPlatform | null; onClose: () => void; existing: AdAccount[] }) {
  const list = useInvoke<{ external_id: string; name: string; currency: string }[]>('ads-connect')
  const connect = useInvoke<AdAccount>('ads-connect', { invalidate: ['ad_accounts'] })
  const [selected, setSelected] = useState<string | null>(null)
  const { mutate: loadAccounts, reset } = list
  useEffect(() => {
    setSelected(null)
    if (platform) loadAccounts({ step: 'accounts', platform })
    else reset()
  }, [platform, loadAccounts, reset])
  const options = list.data ?? []
  const chosen = options.find((o) => o.external_id === selected)
  return (
    <Dialog open={!!platform} onOpenChange={(o) => !o && onClose()}>
      {platform && (
        <DialogContent size="md" title={<span className="flex items-center gap-2"><PlatformIcon platform={platform} size={24} /> Connect {AD_PLATFORMS[platform].label}</span>} description="Choose the ad account to manage in AmarSocialChat.">
          <DialogBody>
            {list.isPending ? (
              <div className="flex flex-col items-center gap-3 py-8 text-sm text-muted-foreground">
                <Loader2 className="size-6 animate-spin" />
                Authorising with {AD_PLATFORMS[platform].label}…
              </div>
            ) : list.error ? (
              <ErrorState error={list.error} onRetry={() => list.mutate({ step: 'accounts', platform })} />
            ) : (
              <div role="radiogroup" className="space-y-2">
                {options.map((o) => {
                  const already = existing.some((e) => e.external_id === o.external_id)
                  return (
                    <button key={o.external_id} role="radio" aria-checked={selected === o.external_id} disabled={already} onClick={() => setSelected(o.external_id)} className={cn('flex w-full items-center gap-3 rounded-xl border p-3 text-left transition disabled:opacity-50', selected === o.external_id ? 'border-primary bg-primary-soft' : 'border-border hover:bg-muted')}>
                      <PlatformIcon platform={platform} size={28} />
                      <div className="min-w-0 flex-1"><div className="text-sm font-medium">{o.name}</div><div className="text-xs text-muted-foreground">{o.external_id} · {o.currency}{already ? ' · already connected' : ''}</div></div>
                      {selected === o.external_id && <Check className="size-4 text-primary" />}
                    </button>
                  )
                })}
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button
              disabled={!chosen} loading={connect.isPending}
              onClick={() => chosen && connect.mutate({ step: 'connect', platform, account: chosen }, {
                onSuccess: (row) => { toast.success(`${row?.name ?? chosen.name} connected`, { description: 'Campaigns and lead forms will sync within a few minutes.' }); onClose() },
              })}
            >
              Connect account
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  )
}
