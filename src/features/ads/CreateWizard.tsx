// /ads/new — create-campaign wizard: objective → audience → budget & schedule → creative → preview.

import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Check, Globe, ImageIcon, Link2, MessageCircle, Music2, Rocket, ThumbsUp, X } from 'lucide-react'
import { useMemo, useState, type KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { AD_PLATFORMS } from '@shared/channels.ts'
import type { AdCampaign } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useInsert, useInvoke, useList } from '@/data/hooks'
import { EmptyState, PageHeader } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Badge, Card, Field, Input, Skeleton, Textarea } from '@/components/ui/primitives'
import { RadioCards, Segmented, Select, Slider } from '@/components/ui/form-controls'
import { Tooltip } from '@/components/ui/overlays'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt } from '@/lib/utils'
import { addDays, money, OBJECTIVES, todayIso } from './lib'
import { PlatformIcon } from './ui'

type Objective = AdCampaign['objective']

interface Draft {
  ad_account_id: string
  name: string
  objective: Objective
  locations: string[]
  age: [number, number]
  interests: string[]
  genders: 'all' | 'male' | 'female'
  daily_budget: number
  start_date: string
  end_date: string
  media_id: string | null
  headline: string
  body: string
  cta: string
}

const STEPS = ['Objective', 'Audience', 'Budget & schedule', 'Creative', 'Preview'] as const
const CTAS = ['Learn more', 'Get quote', 'Book now', 'Send message', 'Sign up', 'Contact us', 'Call now']
const INTEREST_SUGGESTIONS = ['Health & wellness', 'Cosmetic dentistry', 'Weddings', 'Home improvement', 'Renewable energy', 'Parenting', 'Fitness', 'Small business']

export function CreateWizard() {
  const navigate = useNavigate()
  const { can } = useWorkspace()
  const accounts = useList('ad_accounts')
  const media = useList('media_assets', { order: [{ column: 'created_at', ascending: false }] })
  const create = useInvoke<AdCampaign>('ads-create', { invalidate: ['ad_campaigns'] })
  const insertSet = useInsert('ad_sets')
  const insertAd = useInsert('ads')
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const connected = (accounts.data ?? []).filter((a) => a.status === 'connected')
  const [d, setD] = useState<Draft>({
    ad_account_id: '', name: '', objective: 'leads', locations: ['Sydney NSW +15km'], age: [25, 55], interests: [], genders: 'all',
    daily_budget: 40, start_date: todayIso(), end_date: '', media_id: null, headline: '', body: '', cta: 'Get quote',
  })
  const accountId = d.ad_account_id || connected[0]?.id || ''
  const account = connected.find((a) => a.id === accountId)
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))
  const asset = (media.data ?? []).find((m) => m.id === d.media_id)

  const errors = useMemo(() => {
    const e: Record<number, string | null> = {}
    e[0] = !accountId ? 'Connect an ad account first.' : !d.name.trim() ? 'Give your campaign a name.' : null
    e[1] = !d.locations.length ? 'Add at least one location.' : null
    e[2] = !(d.daily_budget >= 5) ? 'The minimum daily budget is $5.' : d.end_date && d.end_date < d.start_date ? 'The end date must be after the start date.' : null
    e[3] = !d.headline.trim() ? 'Add a headline.' : !d.body.trim() ? 'Add the ad text.' : null
    e[4] = null
    return e
  }, [accountId, d])

  const go = (n: number) => { setDir(n > step ? 1 : -1); setStep(n) }
  const firstError = Object.entries(errors).find(([, v]) => v)

  const submit = async () => {
    if (firstError) { go(Number(firstError[0])); return }
    const campaign = await create.mutateAsync({
      campaign: {
        ad_account_id: accountId, name: d.name.trim(), objective: d.objective, daily_budget: d.daily_budget, start_date: d.start_date, end_date: d.end_date || null,
        audience: { locations: d.locations, age_min: d.age[0], age_max: d.age[1], interests: d.interests, genders: d.genders },
      },
    })
    const zero = { spend: 0, impressions: 0, clicks: 0, leads: 0, revenue: 0 }
    const [adSet] = await insertSet.mutateAsync({
      campaign_id: campaign.id, name: 'Main ad set', status: campaign.status, daily_budget: d.daily_budget,
      audience_summary: `${d.locations.join(', ')} · ages ${d.age[0]}–${d.age[1]}${d.interests.length ? ` · ${d.interests.slice(0, 2).join(', ')}` : ''}`, totals: zero,
    })
    await insertAd.mutateAsync({ campaign_id: campaign.id, ad_set_id: adSet.id, name: `${d.headline.trim()} — ${asset?.type === 'video' ? 'Video' : 'Image'}`, status: campaign.status, creative: { headline: d.headline.trim(), body: d.body.trim(), media_url: asset?.url ?? null, cta: d.cta }, rejection_reason: null, totals: zero })
    toast.success(`“${campaign.name}” submitted`, { description: `${AD_PLATFORMS[campaign.platform].label} is reviewing your ad — this usually takes under 24 hours.` })
    navigate(`/ads/campaigns/${campaign.id}`)
  }

  if (accounts.isLoading) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-96" /></div>
  if (!connected.length) {
    return (
      <>
        <PageHeader title="Create campaign" />
        <Card><EmptyState icon={Link2} title="Connect an ad account first" description="Campaigns are created in a connected Meta, Google, TikTok or LinkedIn ad account." action={<Button onClick={() => navigate('/ads/accounts')}>Connect ad account</Button>} /></Card>
      </>
    )
  }
  const canCreate = can('ads.manage')
  const reachLow = Math.round(d.daily_budget * 38 * (d.locations.length || 1) ** 0.3)
  const reachHigh = Math.round(reachLow * 2.6)

  return (
    <div className="mx-auto max-w-5xl">
      <Link to="/ads" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Ads Manager</Link>
      <PageHeader title="Create campaign" description="Set it up once here — we create it on the ad platform and submit it for review." />

      <ol className="mb-6 flex gap-1 overflow-x-auto pb-1" aria-label="Wizard steps">
        {STEPS.map((s, i) => {
          const done = i < step && !errors[i]
          return (
            <li key={s} className="min-w-fit flex-1">
              <button onClick={() => go(i)} aria-current={i === step ? 'step' : undefined} className={cn('flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-[13px] font-medium transition', i === step ? 'border-primary bg-primary-soft text-foreground' : 'border-border/70 bg-surface text-muted-foreground hover:text-foreground')}>
                <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold', i === step || done ? 'bg-primary text-primary-foreground' : 'bg-muted')}>{done ? <Check className="size-3.5" /> : i + 1}</span>
                <span className="whitespace-nowrap">{s}</span>
              </button>
            </li>
          )
        })}
      </ol>

      <Card className="overflow-hidden">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div key={step} custom={dir} initial={{ opacity: 0, x: dir * 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -24 }} transition={{ duration: 0.18 }} className="p-5 sm:p-6">
            {step === 0 && (
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Ad account" htmlFor="wiz-account">
                    <Select id="wiz-account" value={accountId} onValueChange={(v) => set('ad_account_id', v)} options={connected.map((a) => ({ value: a.id, label: <span className="inline-flex items-center gap-2"><PlatformIcon platform={a.platform} size={18} />{a.name}</span> }))} />
                  </Field>
                  <Field label="Campaign name" htmlFor="wiz-name">
                    <Input id="wiz-name" value={d.name} placeholder="e.g. Invisalign Spring Offer — Sydney" onChange={(e) => set('name', e.target.value)} maxLength={120} />
                  </Field>
                </div>
                <div>
                  <div className="mb-2 text-[13px] font-medium">Objective</div>
                  <RadioCards className="sm:grid-cols-2 lg:grid-cols-3" value={d.objective} onChange={(v) => set('objective', v as Objective)} options={OBJECTIVES.map((o) => ({ value: o.value, label: o.label, description: o.description }))} />
                </div>
              </div>
            )}
            {step === 1 && (
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="space-y-5">
                  <ChipsInput label="Locations" placeholder="Suburb, city or postcode + radius, then Enter" values={d.locations} onChange={(v) => set('locations', v)} />
                  <div>
                    <div className="mb-2 flex items-center justify-between text-[13px] font-medium"><span>Age range</span><span className="tabular-nums text-muted-foreground">{d.age[0]}–{d.age[1] >= 65 ? '65+' : d.age[1]}</span></div>
                    <Slider aria-label="Age range" min={18} max={65} step={1} value={d.age} onValueChange={(v) => set('age', [v[0], v[1]] as [number, number])} minStepsBetweenThumbs={1} />
                  </div>
                  <div>
                    <div className="mb-2 text-[13px] font-medium">Gender</div>
                    <Segmented value={d.genders} onChange={(v) => set('genders', v)} options={[{ value: 'all', label: 'All' }, { value: 'female', label: 'Women' }, { value: 'male', label: 'Men' }]} />
                  </div>
                </div>
                <div className="space-y-3">
                  <ChipsInput label="Interests" placeholder="Add an interest, then Enter" values={d.interests} onChange={(v) => set('interests', v)} />
                  <div className="flex flex-wrap gap-1.5">
                    {INTEREST_SUGGESTIONS.filter((s) => !d.interests.includes(s)).map((s) => (
                      <button key={s} onClick={() => set('interests', [...d.interests, s])} className="rounded-full border border-dashed border-border px-2.5 py-1 text-xs text-muted-foreground transition hover:border-primary hover:text-foreground">+ {s}</button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {step === 2 && (
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="space-y-5">
                  <Field label="Daily budget (AUD)" htmlFor="wiz-budget">
                    <Input id="wiz-budget" type="number" min={5} value={Number.isFinite(d.daily_budget) ? d.daily_budget : ''} onChange={(e) => set('daily_budget', e.target.valueAsNumber)} />
                  </Field>
                  <Slider aria-label="Daily budget" min={5} max={300} step={5} value={[Math.min(300, d.daily_budget || 5)]} onValueChange={([v]) => set('daily_budget', v)} />
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Start date" htmlFor="wiz-start"><Input id="wiz-start" type="date" min={todayIso()} value={d.start_date} onChange={(e) => set('start_date', e.target.value)} /></Field>
                    <Field label="End date (optional)" htmlFor="wiz-end"><Input id="wiz-end" type="date" min={addDays(d.start_date, 1)} value={d.end_date} onChange={(e) => set('end_date', e.target.value)} /></Field>
                  </div>
                </div>
                <div className="rounded-xl bg-muted/60 p-4">
                  <div className="text-[13px] font-medium text-muted-foreground">Estimate</div>
                  <div className="mt-2 text-2xl font-bold tabular-nums">{fmt.number(reachLow)}–{fmt.number(reachHigh)}</div>
                  <div className="text-sm text-muted-foreground">people reached per day</div>
                  <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div><div className="text-muted-foreground">Monthly spend</div><div className="font-semibold tabular-nums">{money((d.daily_budget || 0) * 30.4)}</div></div>
                    <div><div className="text-muted-foreground">Est. leads / month</div><div className="font-semibold tabular-nums">{Math.round(((d.daily_budget || 0) * 30.4) / (account?.cpl_target || 40) * 0.8)}–{Math.round(((d.daily_budget || 0) * 30.4) / (account?.cpl_target || 40) * 1.2)}</div></div>
                  </div>
                  <p className="mt-4 text-xs text-muted-foreground">Estimates use your account’s CPL target of {money(account?.cpl_target ?? 40)}. Actual results vary.</p>
                </div>
              </div>
            )}
            {step === 3 && (
              <div className="grid gap-6 lg:grid-cols-2">
                <div>
                  <div className="mb-2 text-[13px] font-medium">Media</div>
                  {media.isLoading ? <Skeleton className="h-56" /> : !media.data?.length ? (
                    <EmptyState compact icon={ImageIcon} title="Your media library is empty" description="Upload images or videos in the Publisher’s media library." />
                  ) : (
                    <div className="grid max-h-80 grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
                      {media.data.map((m) => (
                        <button key={m.id} onClick={() => set('media_id', d.media_id === m.id ? null : m.id)} aria-pressed={d.media_id === m.id} aria-label={`Use ${m.name}`} className={cn('relative aspect-square overflow-hidden rounded-lg ring-2 ring-transparent transition', d.media_id === m.id && 'ring-primary')}>
                          <img src={m.thumbnail_url ?? m.url} alt={m.alt_text || m.name} className="size-full object-cover" />
                          {m.type === 'video' && <span className="absolute bottom-1 left-1 rounded bg-dark/70 px-1 text-[10px] font-semibold text-white">Video</span>}
                          {d.media_id === m.id && <span className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground"><Check className="size-3" /></span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="space-y-4">
                  <Field label="Headline" htmlFor="wiz-headline" hint={`${d.headline.length}/40`}><Input id="wiz-headline" maxLength={40} value={d.headline} onChange={(e) => set('headline', e.target.value)} placeholder="Straighter teeth, no metal" /></Field>
                  <Field label="Primary text" htmlFor="wiz-body" hint={`${d.body.length}/250`}><Textarea id="wiz-body" maxLength={250} value={d.body} onChange={(e) => set('body', e.target.value)} placeholder="Book a free consult and see your new smile in 3D before you start." /></Field>
                  <Field label="Call to action" htmlFor="wiz-cta"><Select id="wiz-cta" value={d.cta} onValueChange={(v) => set('cta', v)} options={CTAS.map((c) => ({ value: c, label: c }))} /></Field>
                </div>
              </div>
            )}
            {step === 4 && account && (
              <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
                <div className="space-y-3 text-sm">
                  <h3 className="text-base font-semibold">Review</h3>
                  {[
                    ['Account', <span className="inline-flex items-center gap-2"><PlatformIcon platform={account.platform} size={18} />{account.name}</span>, 0],
                    ['Campaign', `${d.name || '—'} · ${OBJECTIVES.find((o) => o.value === d.objective)?.label}`, 0],
                    ['Audience', `${d.locations.join(', ')} · ages ${d.age[0]}–${d.age[1] >= 65 ? '65+' : d.age[1]} · ${d.genders === 'all' ? 'all genders' : d.genders === 'female' ? 'women' : 'men'}${d.interests.length ? ` · ${d.interests.join(', ')}` : ''}`, 1],
                    ['Budget', `${money(d.daily_budget || 0)}/day from ${fmt.date(`${d.start_date}T12:00:00`)}${d.end_date ? ` to ${fmt.date(`${d.end_date}T12:00:00`)}` : ', ongoing'}`, 2],
                    ['Creative', `${d.headline || '—'} · ${d.cta}${asset ? ` · ${asset.name}` : ' · no media'}`, 3],
                  ].map(([label, value, s]) => (
                    <div key={String(label)} className="flex items-start justify-between gap-3 rounded-xl border border-border/60 p-3">
                      <div className="min-w-0"><div className="text-xs text-muted-foreground">{label}</div><div className="mt-0.5 break-words font-medium">{value}</div>{errors[s as number] && <div className="mt-1 text-xs text-[#a3271e] dark:text-[#ff9b92]">{errors[s as number]}</div>}</div>
                      <Button variant="link" size="sm" onClick={() => go(s as number)}>Edit</Button>
                    </div>
                  ))}
                </div>
                <div>
                  <div className="mb-2 text-[13px] font-medium text-muted-foreground">{AD_PLATFORMS[account.platform].label} preview</div>
                  <AdPreview platform={account.platform} brand={account.name.split('—')[0].trim()} headline={d.headline || 'Your headline'} body={d.body || 'Your ad text appears here.'} cta={d.cta} image={asset?.url ?? null} />
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
        <div className="flex items-center justify-between gap-3 border-t border-border/60 px-5 py-4 sm:px-6">
          <Button variant="ghost" onClick={() => (step === 0 ? navigate('/ads') : go(step - 1))}><ArrowLeft /> {step === 0 ? 'Cancel' : 'Back'}</Button>
          <div className="flex items-center gap-3">
            {errors[step] && <span className="hidden text-xs text-[#a3271e] sm:inline dark:text-[#ff9b92]">{errors[step]}</span>}
            {step < STEPS.length - 1 ? (
              <Button disabled={!!errors[step]} onClick={() => go(step + 1)}>Next <ArrowRight /></Button>
            ) : canCreate ? (
              <Button variant="gradient" loading={create.isPending || insertSet.isPending || insertAd.isPending} disabled={!!firstError} onClick={submit}><Rocket /> Create campaign</Button>
            ) : (
              <Tooltip content={permissionHint('ads.manage')}><span tabIndex={0}><Button variant="gradient" disabled><Rocket /> Create campaign</Button></span></Tooltip>
            )}
          </div>
        </div>
      </Card>
    </div>
  )
}

function ChipsInput({ label, placeholder, values, onChange }: { label: string; placeholder: string; values: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState('')
  const id = `chips-${label.toLowerCase()}`
  const add = () => {
    const v = text.trim().replace(/,$/, '')
    if (v && !values.includes(v)) onChange([...values, v])
    setText('')
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add() }
    if (e.key === 'Backspace' && !text && values.length) onChange(values.slice(0, -1))
  }
  return (
    <Field label={label} htmlFor={id}>
      <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-[10px] border border-input bg-surface px-2 py-1.5 focus-within:outline-2 focus-within:outline-ring">
        {values.map((v) => (
          <Badge key={v} variant="primary" className="py-1">
            {v}
            <button aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))} className="rounded-full hover:text-foreground"><X className="size-3" /></button>
          </Badge>
        ))}
        <input id={id} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} onBlur={add} placeholder={values.length ? '' : placeholder} className="min-w-32 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground" />
      </div>
    </Field>
  )
}

/** Platform-styled ad mock-ups (simplified, no third-party assets). */
export function AdPreview({ platform, brand, headline, body, cta, image }: { platform: keyof typeof AD_PLATFORMS; brand: string; headline: string; body: string; cta: string; image: string | null }) {
  const media = image ? <img src={image} alt="" className="size-full object-cover" /> : <div className="flex size-full items-center justify-center bg-muted text-muted-foreground"><ImageIcon className="size-8" /></div>
  if (platform === 'google') {
    return (
      <div className="rounded-xl border border-border bg-white p-4 text-[#202124] shadow-soft">
        <div className="flex items-center gap-2 text-xs"><span className="font-bold">Sponsored</span></div>
        <div className="mt-1 flex items-center gap-2 text-xs text-[#4d5156]"><Globe className="size-4" /> {brand.toLowerCase().replace(/\s+/g, '')}.com.au</div>
        <div className="mt-1 text-lg leading-snug text-[#1a0dab]">{headline} | {brand}</div>
        <p className="mt-1 text-sm text-[#4d5156]">{body}</p>
        <div className="mt-2 text-sm text-[#1a0dab]">{cta} ›</div>
      </div>
    )
  }
  if (platform === 'tiktok') {
    return (
      <div className="relative mx-auto aspect-[9/16] max-h-[520px] overflow-hidden rounded-2xl bg-black text-white shadow-lift">
        <div className="absolute inset-0 opacity-90">{media}</div>
        <div className="absolute inset-x-0 bottom-0 space-y-2 bg-gradient-to-t from-black/85 to-transparent p-4 pt-16">
          <div className="text-sm font-semibold">@{brand.toLowerCase().replace(/\s+/g, '')} <span className="ml-1 rounded bg-white/20 px-1 text-[10px] font-medium">Sponsored</span></div>
          <p className="line-clamp-3 text-[13px]">{body}</p>
          <div className="flex items-center gap-1.5 text-xs opacity-80"><Music2 className="size-3.5" /> Promoted music</div>
          <div className="rounded-md bg-[#fe2c55] py-2 text-center text-sm font-semibold text-white">{cta}</div>
        </div>
      </div>
    )
  }
  const isLinkedIn = platform === 'linkedin'
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-white text-[#1c1e21] shadow-soft">
      <div className="flex items-center gap-2 p-3">
        <span className="flex size-9 items-center justify-center rounded-full bg-[#f57722] text-sm font-bold text-[#393939]">{brand[0]}</span>
        <div><div className="text-sm font-semibold">{brand}</div><div className="text-xs text-[#65676b]">{isLinkedIn ? 'Promoted' : 'Sponsored · 🌏'}</div></div>
      </div>
      <p className="px-3 pb-2 text-sm">{body}</p>
      <div className="aspect-[1.91/1]">{media}</div>
      <div className="flex items-center justify-between gap-3 bg-[#f0f2f5] px-3 py-2.5">
        <div className="min-w-0"><div className="text-[11px] uppercase text-[#65676b]">{brand.toLowerCase().replace(/\s+/g, '')}.com.au</div><div className="truncate text-sm font-semibold">{headline}</div></div>
        <span className={cn('shrink-0 rounded-md px-3 py-1.5 text-sm font-semibold', isLinkedIn ? 'rounded-full border border-[#0a66c2] text-[#0a66c2]' : 'bg-[#e4e6eb] text-[#1c1e21]')}>{cta}</span>
      </div>
      <div className="flex justify-around border-t border-[#e4e6eb] py-2 text-xs text-[#65676b]">
        <span className="inline-flex items-center gap-1"><ThumbsUp className="size-3.5" /> Like</span>
        <span className="inline-flex items-center gap-1"><MessageCircle className="size-3.5" /> Comment</span>
      </div>
    </div>
  )
}
