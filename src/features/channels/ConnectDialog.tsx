// Mocked OAuth connect / reconnect flow: explain → provider consent → pick account → connected.

import { AnimatePresence, motion } from 'framer-motion'
import { Check, CheckCircle2, Clock, ExternalLink, Loader2, Lock, ShieldCheck, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CHANNELS, type ChannelType } from '@shared/channels.ts'
import type { Channel } from '@shared/types.ts'
import { ChannelIcon } from '@/components/channel'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Skeleton } from '@/components/ui/primitives'
import { DATA_MODE, DEMO_TOOLS } from '@/data/backend'
import { EmailConnectDialog } from './EmailConnectDialog'
import { WhatsAppConnectDialog } from './WhatsAppConnectDialog'
import { WordPressConnectDialog } from './WordPressConnectDialog'
import { useInvoke } from '@/data/hooks'
import { cn, fmt } from '@/lib/utils'
import { requestedPermissions } from './channelUtils'
import { isMetaChannel, META_ENABLED, startMetaLogin } from './metaLogin'
import { useWorkspace } from '@/app/session'

interface ProviderAccount {
  external_id: string
  name: string
  handle: string
  avatar_url: string | null
  followers: number
}

type Step = 'intro' | 'consent' | 'accounts' | 'done'
const STEPS: Step[] = ['intro', 'consent', 'accounts', 'done']
const STEP_LABEL: Record<Step, string> = { intro: 'Permissions', consent: 'Authorise', accounts: 'Choose account', done: 'Connected' }

export function ConnectDialog({ type, channel, open, onOpenChange }: { type: ChannelType | null; channel?: Channel | null; open: boolean; onOpenChange: (v: boolean) => void }) {
  const { workspace } = useWorkspace()
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>('intro')
  const [consentLoading, setConsentLoading] = useState(true)
  const [selected, setSelected] = useState<string | null>(null)
  const accounts = useInvoke<ProviderAccount[]>('oauth-connect')
  const connect = useInvoke<Channel>('oauth-connect', { invalidate: ['channels', 'audit_logs'] })

  const reset = accounts.reset
  const resetConnect = connect.reset
  useEffect(() => {
    if (open) {
      setStep('intro')
      setSelected(null)
      reset()
      resetConnect()
    }
  }, [open, type, reset, resetConnect])

  // Simulated provider page load.
  useEffect(() => {
    if (step !== 'consent') return
    setConsentLoading(true)
    const t = setTimeout(() => setConsentLoading(false), 900)
    return () => clearTimeout(t)
  }, [step])

  if (!type) return null
  if (type === 'email' && DATA_MODE === 'supabase') return <EmailConnectDialog open={open} onOpenChange={onOpenChange} channel={channel} />
  if (type === 'whatsapp' && DATA_MODE === 'supabase') return <WhatsAppConnectDialog open={open} onOpenChange={onOpenChange} channel={channel} />
  if (type === 'wordpress' && DATA_MODE === 'supabase') return <WordPressConnectDialog open={open} onOpenChange={onOpenChange} channel={channel} />
  const def = CHANNELS[type]
  const perms = requestedPermissions(type)
  const reconnecting = !!channel
  const realMeta = META_ENABLED && isMetaChannel(type)

  const authorise = () => {
    setStep('accounts')
    accounts.mutate({ step: 'accounts', channelType: type }, {
      onSuccess: (list) => {
        const match = channel ? list.find((a) => a.name === channel.name) : undefined
        setSelected((match ?? list[0])?.external_id ?? null)
      },
    })
  }

  const finish = () => {
    const acc = accounts.data?.find((a) => a.external_id === selected)
    if (!acc) return
    // When reconnecting keep the account identity the team knows; the fresh token comes from the new grant.
    const account = channel ? { external_id: channel.external_id, name: channel.name, handle: channel.handle, followers: channel.followers || acc.followers } : acc
    connect.mutate({ step: 'connect', channelType: type, account, ...(channel ? { channelId: channel.id } : {}) }, { onSuccess: () => setStep('done') })
  }

  const idx = STEPS.indexOf(step)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="md"
        title={
          <span className="flex items-center gap-2.5">
            <ChannelIcon type={type} size={28} />
            {reconnecting ? `Reconnect ${def.shortLabel}` : `Connect ${def.label}`}
          </span>
        }
        description={reconnecting ? `Refresh access for ${channel!.name}` : `Link a ${def.accountNoun.toLowerCase()} to ${workspace.name}`}
      >
        {/* Stepper */}
        <ol className="flex items-center gap-2 px-6 pt-4" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s} className="flex flex-1 items-center gap-2">
              <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition-colors', i < idx || step === 'done' ? 'bg-success-soft text-[#1f6e4a] dark:text-[#7fd8ad]' : i === idx ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')} aria-current={i === idx ? 'step' : undefined}>
                {i < idx || step === 'done' ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
              </span>
              <span className={cn('hidden truncate text-xs font-medium sm:block', i === idx ? 'text-foreground' : 'text-muted-foreground')}>{STEP_LABEL[s]}</span>
              {i < STEPS.length - 1 && <span className={cn('h-px flex-1', i < idx ? 'bg-success' : 'bg-border')} />}
            </li>
          ))}
        </ol>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }}>
            {step === 'intro' && (
              <>
                <DialogBody>
                  <p className="text-sm text-muted-foreground">
                    You’ll be sent to {def.shortLabel} to sign in and approve access. AmarSocialChat will request permission to:
                  </p>
                  <ul className="space-y-2">
                    {perms.map((p) => (
                      <li key={p} className="flex items-start gap-2.5 text-sm">
                        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-success-soft text-[#1f6e4a] dark:text-[#7fd8ad]"><Check className="size-3" strokeWidth={3} /></span>
                        {p}
                      </li>
                    ))}
                  </ul>
                  <div className="flex items-start gap-2.5 rounded-xl bg-muted/70 p-3 text-xs text-muted-foreground">
                    <Lock className="mt-0.5 size-4 shrink-0" />
                    Access tokens are encrypted at rest and never shown in the app. You can disconnect at any time from this page or from your {def.shortLabel} settings.
                  </div>
                  {def.windowPolicy && <p className="text-xs text-muted-foreground"><span className="font-semibold text-foreground">Messaging window:</span> {def.windowPolicy}</p>}
                  {realMeta && type === 'instagram' && (
                    <p className="text-xs text-muted-foreground">Instagram connects through Facebook: sign in with the Facebook account that manages the Page linked to your Instagram professional account.</p>
                  )}
                  {!DEMO_TOOLS && !realMeta && (
                    <div className="flex items-start gap-2.5 rounded-xl bg-accent-soft p-3 text-sm">
                      <Clock className="mt-0.5 size-4 shrink-0" />
                      <span><span className="font-semibold">Coming soon.</span> We’re finishing the official {def.shortLabel} integration and approval. We’ll email you as soon as you can connect.</span>
                    </div>
                  )}
                </DialogBody>
                <DialogFooter>
                  <Button variant="ghost" onClick={() => onOpenChange(false)}>{DEMO_TOOLS || realMeta ? 'Cancel' : 'Close'}</Button>
                  {realMeta ? (
                    <Button onClick={() => startMetaLogin({ workspaceId: workspace.id, channelType: type as 'facebook' | 'instagram', channelId: channel?.id })}>
                      Continue with Facebook <ExternalLink />
                    </Button>
                  ) : DEMO_TOOLS && (
                    <Button onClick={() => setStep('consent')}>
                      Continue with {def.shortLabel} <ExternalLink />
                    </Button>
                  )}
                </DialogFooter>
              </>
            )}

            {step === 'consent' && (
              <DialogBody>
                {/* Simulated provider consent screen */}
                <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-soft">
                  <div className="flex items-center gap-2 px-4 py-2.5" style={{ background: def.colour, color: def.onColour }}>
                    <ChannelIcon type={type} size={22} className="ring-1 ring-white/40" />
                    <span className="text-sm font-semibold">{def.shortLabel}</span>
                    <span className="ml-auto flex items-center gap-1 text-[11px] opacity-90"><Lock className="size-3" /> secure sign-in</span>
                  </div>
                  <div className="border-b border-border bg-muted/50 px-4 py-1.5 font-mono text-[11px] text-muted-foreground">
                    https://{type === 'google_business' || type === 'youtube' || type === 'email' ? 'accounts.google.com' : `${type.replace('_', '')}.com`}/oauth/authorize?client_id=amarsocialchat
                  </div>
                  {consentLoading ? (
                    <div className="space-y-3 p-5" aria-busy>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading {def.shortLabel}…</div>
                      <Skeleton className="h-4 w-2/3" />
                      <Skeleton className="h-3 w-full" />
                      <Skeleton className="h-3 w-5/6" />
                    </div>
                  ) : (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4 p-5">
                      <div className="flex items-center justify-center gap-3">
                        <span className="flex size-11 items-center justify-center rounded-xl bg-brand-gradient text-base font-bold text-dark">A</span>
                        <span className="h-px w-8 border-t-2 border-dashed border-border" />
                        <ChannelIcon type={type} size={44} />
                      </div>
                      <p className="text-center text-sm">
                        <span className="font-semibold">AmarSocialChat</span> wants to access your {def.shortLabel} account
                      </p>
                      <ul className="space-y-1.5 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
                        {perms.map((p) => <li key={p} className="flex gap-2"><ShieldCheck className="size-3.5 shrink-0" />{p}</li>)}
                      </ul>
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => setStep('intro')}>Cancel</Button>
                        <button
                          onClick={authorise}
                          className="inline-flex h-8 items-center rounded-lg px-4 text-[13px] font-semibold shadow-soft transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          style={{ background: def.colour, color: def.onColour }}
                        >
                          Allow access
                        </button>
                      </div>
                    </motion.div>
                  )}
                </div>
              </DialogBody>
            )}

            {step === 'accounts' && (
              <>
                <DialogBody>
                  <p className="text-sm text-muted-foreground">
                    {reconnecting ? `Confirm the ${def.accountNoun.toLowerCase()} to refresh.` : `Choose the ${def.accountNoun.toLowerCase()} to connect.`}
                  </p>
                  {accounts.isPending ? (
                    <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}</div>
                  ) : accounts.isError ? (
                    <div className="rounded-xl bg-danger-soft p-4 text-sm">
                      Couldn’t load accounts from {def.shortLabel}.{' '}
                      <button className="font-semibold underline" onClick={authorise}>Try again</button>
                    </div>
                  ) : (
                    <div role="radiogroup" className="space-y-2">
                      {(accounts.data ?? []).map((a) => {
                        const active = selected === a.external_id
                        return (
                          <button
                            key={a.external_id}
                            role="radio"
                            aria-checked={active}
                            onClick={() => setSelected(a.external_id)}
                            className={cn('flex w-full items-center gap-3 rounded-xl border p-3 text-left transition focus-visible:outline-2 focus-visible:outline-ring', active ? 'border-primary bg-primary-soft' : 'border-border bg-surface hover:border-muted-foreground/40')}
                          >
                            <ChannelIcon type={type} size={36} rounded="full" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold">{a.name}</span>
                              <span className="block truncate text-xs text-muted-foreground">{a.handle}{a.followers ? ` · ${fmt.compact(a.followers)} followers` : ''}</span>
                            </span>
                            <span className={cn('flex size-5 items-center justify-center rounded-full border-[1.5px]', active ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/50')}>
                              {active && <Check className="size-3" strokeWidth={3} />}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </DialogBody>
                <DialogFooter>
                  <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
                  <Button onClick={finish} disabled={!selected || accounts.isPending} loading={connect.isPending}>
                    {reconnecting ? 'Reconnect' : 'Connect account'}
                  </Button>
                </DialogFooter>
              </>
            )}

            {step === 'done' && (
              <>
                <DialogBody className="py-8 text-center">
                  <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', bounce: 0.5 }} className="mx-auto flex size-16 items-center justify-center rounded-full bg-success-soft">
                    <CheckCircle2 className="size-9 text-[#1f6e4a] dark:text-[#7fd8ad]" />
                  </motion.div>
                  <div>
                    <h3 className="text-lg font-semibold">{reconnecting ? 'Connection restored' : `${def.shortLabel} connected`}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      <span className="font-medium text-foreground">{connect.data?.name}</span> is syncing. New {def.capabilities.can_read_dms ? 'messages' : 'comments'} will appear within a minute.
                    </p>
                    {connect.data?.token_expires_at && <p className="mt-1 text-xs text-muted-foreground">Access valid until {fmt.date(connect.data.token_expires_at)}</p>}
                  </div>
                </DialogBody>
                <DialogFooter>
                  {def.capabilities.can_read_dms && (
                    <Button variant="outline" onClick={() => { onOpenChange(false); navigate('/inbox') }}>
                      <Users /> Go to inbox
                    </Button>
                  )}
                  <Button onClick={() => onOpenChange(false)}>Done</Button>
                </DialogFooter>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  )
}
