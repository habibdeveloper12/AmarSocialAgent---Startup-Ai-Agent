// Mocked connect flow. OAuth: permissions → simulated provider consent → finishing → done.
// API key: paste key → verifying → done. No external calls: the row is written once the fake step completes.

import { AnimatePresence, motion } from 'framer-motion'
import { Check, CheckCircle2, ExternalLink, KeyRound, Loader2, Lock, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Integration } from '@shared/types.ts'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Field, Input, Progress, Skeleton } from '@/components/ui/primitives'
import { useInsert, useUpdate } from '@/data/hooks'
import { useWorkspace } from '@/app/session'
import { cn } from '@/lib/utils'
import { defaultConfig, type IntegrationDef } from './catalogue'
import { AppTile, nowIso } from './parts'

type Step = 'intro' | 'consent' | 'key' | 'working' | 'done'

const WORK_STAGES = {
  oauth: ['Exchanging the authorisation code', 'Checking granted permissions', 'Running the first sync'],
  api_key: ['Verifying the key', 'Checking permissions', 'Running the first sync'],
}

export function ConnectDialog({ def, existing, open, onOpenChange, onConfigure }: {
  def: IntegrationDef | null
  existing: Integration | null
  open: boolean
  onOpenChange: (v: boolean) => void
  onConfigure: () => void
}) {
  const { workspace } = useWorkspace()
  const [step, setStep] = useState<Step>('intro')
  const [consentLoading, setConsentLoading] = useState(true)
  const [key, setKey] = useState('')
  const [keyError, setKeyError] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const insert = useInsert('integrations')
  const update = useUpdate('integrations')

  useEffect(() => {
    if (!open || !def) return
    setStep(def.auth === 'oauth' ? 'intro' : 'key')
    setKey('')
    setKeyError(null)
    setProgress(0)
  }, [open, def])

  useEffect(() => {
    if (step !== 'consent') return
    setConsentLoading(true)
    const t = setTimeout(() => setConsentLoading(false), 900)
    return () => clearTimeout(t)
  }, [step])

  if (!def) return null
  const reconnecting = !!existing && existing.status !== 'disconnected'
  const stages = WORK_STAGES[def.auth]
  const stageIdx = Math.min(stages.length - 1, Math.floor(progress / (100 / stages.length)))

  const persist = async () => {
    const hint = def.auth === 'api_key' ? { key_hint: `••••${key.trim().slice(-4)}` } : { account: `${workspace.name} (${def.name})` }
    const now = nowIso()
    const patch = { status: 'connected' as const, connected_at: now, last_sync_at: now, config: { ...defaultConfig(def), ...(existing?.config ?? {}), ...hint, error: undefined } }
    if (existing) await update.mutateAsync({ id: existing.id, patch })
    else await insert.mutateAsync({ provider: def.provider, ...patch })
  }

  const run = () => {
    setStep('working')
    setProgress(0)
    const started = Date.now()
    const tick = setInterval(() => {
      const p = Math.min(100, ((Date.now() - started) / 1800) * 100)
      setProgress(p)
      if (p >= 100) {
        clearInterval(tick)
        persist().then(() => setStep('done')).catch(() => setStep(def.auth === 'oauth' ? 'intro' : 'key'))
      }
    }, 90)
  }

  const submitKey = () => {
    const v = key.trim()
    if (v.length < 8) return setKeyError(`That doesn’t look like a valid ${def.keyLabel ?? 'API key'}.`)
    if (/invalid|test_fail/i.test(v)) return setKeyError(`${def.name} rejected this key. Check it hasn’t been revoked and try again.`)
    setKeyError(null)
    run()
  }

  const flowSteps: Step[] = def.auth === 'oauth' ? ['intro', 'consent', 'working', 'done'] : ['key', 'working', 'done']
  const labels: Record<Step, string> = { intro: 'Permissions', consent: 'Authorise', key: 'API key', working: 'Connecting', done: 'Connected' }
  const idx = flowSteps.indexOf(step)

  return (
    <Dialog open={open} onOpenChange={(v) => step !== 'working' && onOpenChange(v)}>
      <DialogContent
        size="md"
        title={<span className="flex items-center gap-2.5"><AppTile def={def} size={28} />{reconnecting || existing?.status === 'error' ? `Reconnect ${def.name}` : `Connect ${def.name}`}</span>}
        description={def.description}
      >
        <ol className="flex items-center gap-2 px-6 pt-4" aria-label="Progress">
          {flowSteps.map((s, i) => (
            <li key={s} className="flex flex-1 items-center gap-2">
              <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition-colors', i < idx || step === 'done' ? 'bg-success-soft text-[#1f6e4a] dark:text-[#7fd8ad]' : i === idx ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')} aria-current={i === idx ? 'step' : undefined}>
                {i < idx || step === 'done' ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
              </span>
              <span className={cn('hidden truncate text-xs font-medium sm:block', i === idx ? 'text-foreground' : 'text-muted-foreground')}>{labels[s]}</span>
              {i < flowSteps.length - 1 && <span className={cn('h-px flex-1', i < idx ? 'bg-success' : 'bg-border')} />}
            </li>
          ))}
        </ol>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }}>
            {step === 'intro' && (
              <>
                <DialogBody>
                  <p className="text-sm text-muted-foreground">You’ll be sent to {def.name} to sign in and approve access. AmarSocialChat will request permission to:</p>
                  <ul className="space-y-2">
                    {def.scopes.map((p) => (
                      <li key={p} className="flex items-start gap-2.5 text-sm">
                        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-success-soft text-[#1f6e4a] dark:text-[#7fd8ad]"><Check className="size-3" strokeWidth={3} /></span>
                        {p}
                      </li>
                    ))}
                  </ul>
                  <div className="flex items-start gap-2.5 rounded-xl bg-muted/70 p-3 text-xs text-muted-foreground">
                    <Lock className="mt-0.5 size-4 shrink-0" />
                    Tokens are stored encrypted on the server and never shown in the app. {def.docsHint}
                  </div>
                </DialogBody>
                <DialogFooter>
                  <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
                  <Button onClick={() => setStep('consent')}>Continue to {def.name} <ExternalLink /></Button>
                </DialogFooter>
              </>
            )}

            {step === 'consent' && (
              <DialogBody>
                <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-soft">
                  <div className="flex items-center gap-2 px-4 py-2.5" style={{ background: def.colour, color: def.onColour }}>
                    <span className="text-sm font-semibold">{def.name}</span>
                    <span className="ml-auto flex items-center gap-1 text-[11px] opacity-90"><Lock className="size-3" /> secure sign-in</span>
                  </div>
                  <div className="truncate border-b border-border bg-muted/50 px-4 py-1.5 font-mono text-[11px] text-muted-foreground">
                    https://{def.provider.replace('_', '')}.com/oauth/authorize?client_id=amarsocialchat
                  </div>
                  {consentLoading ? (
                    <div className="space-y-3 p-5" aria-busy>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading {def.name}…</div>
                      <Skeleton className="h-4 w-2/3" />
                      <Skeleton className="h-3 w-full" />
                      <Skeleton className="h-3 w-5/6" />
                    </div>
                  ) : (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4 p-5">
                      <div className="flex items-center justify-center gap-3">
                        <span className="flex size-11 items-center justify-center rounded-xl bg-brand-gradient text-base font-bold text-dark">A</span>
                        <span className="h-px w-8 border-t-2 border-dashed border-border" />
                        <AppTile def={def} size={44} />
                      </div>
                      <p className="text-center text-sm"><span className="font-semibold">AmarSocialChat</span> wants to access your {def.name} account</p>
                      <ul className="space-y-1.5 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
                        {def.scopes.map((p) => <li key={p} className="flex gap-2"><ShieldCheck className="size-3.5 shrink-0" />{p}</li>)}
                      </ul>
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => setStep('intro')}>Cancel</Button>
                        <button
                          onClick={run}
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

            {step === 'key' && (
              <form onSubmit={(e) => { e.preventDefault(); submitKey() }}>
                <DialogBody>
                  <Field label={def.keyLabel ?? 'API key'} htmlFor="integration-key" hint={def.docsHint}>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input id="integration-key" autoFocus autoComplete="off" spellCheck={false} className="pl-9 font-mono" placeholder={def.keyPlaceholder} value={key} onChange={(e) => { setKey(e.target.value); setKeyError(null) }} aria-invalid={!!keyError} />
                    </div>
                  </Field>
                  {keyError && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm">{keyError}</p>}
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">This connection can</p>
                    <ul className="space-y-1.5">
                      {def.scopes.map((p) => <li key={p} className="flex gap-2 text-sm"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" />{p}</li>)}
                    </ul>
                  </div>
                  <div className="flex items-start gap-2.5 rounded-xl bg-muted/70 p-3 text-xs text-muted-foreground">
                    <Lock className="mt-0.5 size-4 shrink-0" />
                    The key is sent to the server once and stored encrypted. Only the last four characters are shown afterwards.
                  </div>
                </DialogBody>
                <DialogFooter>
                  <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
                  <Button type="submit" disabled={!key.trim()}>Verify and connect</Button>
                </DialogFooter>
              </form>
            )}

            {step === 'working' && (
              <DialogBody className="py-8">
                <div className="flex items-center gap-3">
                  <Loader2 className="size-5 animate-spin text-muted-foreground" />
                  <span className="text-sm font-medium" aria-live="polite">{stages[stageIdx]}…</span>
                </div>
                <Progress value={progress} />
                <ul className="space-y-1.5 text-sm">
                  {stages.map((s, i) => (
                    <li key={s} className={cn('flex items-center gap-2', i <= stageIdx ? 'text-foreground' : 'text-muted-foreground')}>
                      {i < stageIdx ? <CheckCircle2 className="size-4 text-[#1f6e4a] dark:text-[#7fd8ad]" /> : i === stageIdx ? <Loader2 className="size-4 animate-spin" /> : <span className="size-4 rounded-full border border-border" />}
                      {s}
                    </li>
                  ))}
                </ul>
              </DialogBody>
            )}

            {step === 'done' && (
              <>
                <DialogBody className="py-8 text-center">
                  <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', bounce: 0.5 }} className="mx-auto flex size-16 items-center justify-center rounded-full bg-success-soft">
                    <CheckCircle2 className="size-9 text-[#1f6e4a] dark:text-[#7fd8ad]" />
                  </motion.div>
                  <div>
                    <h3 className="text-lg font-semibold">{def.name} connected</h3>
                    <p className="mt-1 text-sm text-muted-foreground">The first sync finished. Review the settings to choose what’s shared.</p>
                  </div>
                </DialogBody>
                <DialogFooter>
                  <Button variant="outline" onClick={() => onOpenChange(false)}>Done</Button>
                  <Button onClick={() => { onOpenChange(false); onConfigure() }}>Configure</Button>
                </DialogFooter>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  )
}
