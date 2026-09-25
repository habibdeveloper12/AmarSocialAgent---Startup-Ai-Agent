import { useQueryClient } from '@tanstack/react-query'
import { Check, Copy, Download, KeyRound, ShieldCheck, ShieldOff, Smartphone } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useWorkspace } from '@/app/session'
import { useUpdate } from '@/data/hooks'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Badge, Skeleton } from '@/components/ui/primitives'
import { cn, downloadFile } from '@/lib/utils'
import { ConfirmDialog, SectionCard } from './shared'

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const randomFrom = (alphabet: string, n: number) => {
  const buf = new Uint32Array(n)
  crypto.getRandomValues(buf)
  return Array.from(buf, (x) => alphabet[x % alphabet.length]).join('')
}
const newSecret = () => randomFrom(B32, 16)
const newRecoveryCodes = () => Array.from({ length: 10 }, () => `${randomFrom('abcdefghjkmnpqrstuvwxyz23456789', 4)}-${randomFrom('abcdefghjkmnpqrstuvwxyz23456789', 4)}`)

/** Decorative QR-style code drawn from the secret (mock — a real build renders the otpauth URI). */
function QrPlaceholder({ seed }: { seed: string }) {
  const N = 25
  const cells = useMemo(() => {
    let h = 2166136261
    for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
    const out: boolean[] = []
    for (let i = 0; i < N * N; i++) {
      h ^= h << 13; h ^= h >>> 17; h ^= h << 5
      out.push((h >>> 0) % 100 < 48)
    }
    return out
  }, [seed])
  const inFinder = (x: number, y: number) => [[0, 0], [N - 7, 0], [0, N - 7]].some(([fx, fy]) => x >= fx - 1 && x <= fx + 7 && y >= fy - 1 && y <= fy + 7)
  return (
    <svg viewBox={`-2 -2 ${N + 4} ${N + 4}`} className="size-44 rounded-xl bg-white p-1 shadow-soft" role="img" aria-label="QR code for your authenticator app">
      <rect x={-2} y={-2} width={N + 4} height={N + 4} fill="#fff" />
      {cells.map((on, i) => {
        const x = i % N, y = Math.floor(i / N)
        return on && !inFinder(x, y) ? <rect key={i} x={x} y={y} width={1.02} height={1.02} fill="#393939" /> : null
      })}
      {[[0, 0], [N - 7, 0], [0, N - 7]].map(([x, y]) => (
        <g key={`${x}-${y}`} fill="#393939">
          <path d={`M${x} ${y}h7v7h-7z M${x + 1} ${y + 1}v5h5v-5z`} fillRule="evenodd" />
          <rect x={x + 2} y={y + 2} width={3} height={3} />
        </g>
      ))}
    </svg>
  )
}

function RecoveryCodes({ codes }: { codes: string[] }) {
  const text = codes.join('\n')
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/70 p-4 font-mono text-sm">
        {codes.map((c) => <span key={c}>{c}</span>)}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => navigator.clipboard?.writeText(text).then(() => toast.success('Recovery codes copied'), () => toast.error('Couldn’t copy — select and copy manually'))}><Copy /> Copy</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => downloadFile('amarsocialchat-recovery-codes.txt', text, 'text/plain')}><Download /> Download</Button>
      </div>
      <p className="text-xs text-muted-foreground">Each code works once. Store them somewhere safe — they’re the only way in if you lose your phone.</p>
    </div>
  )
}

function SetupDialog({ open, onOpenChange, onEnabled }: { open: boolean; onOpenChange: (v: boolean) => void; onEnabled: () => Promise<void> }) {
  const { profile } = useWorkspace()
  const [step, setStep] = useState<'scan' | 'verify' | 'codes'>('scan')
  const [secret, setSecret] = useState(newSecret)
  const [codes, setCodes] = useState<string[]>([])
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const refs = useRef<(HTMLInputElement | null)[]>([])

  const reset = () => {
    setStep('scan'); setSecret(newSecret()); setDigits(Array(6).fill('')); setError(null); setCodes([])
  }
  const close = (v: boolean) => {
    onOpenChange(v)
    if (!v) setTimeout(reset, 200)
  }

  const setDigit = (i: number, v: string) => {
    const clean = v.replace(/\D/g, '')
    if (clean.length > 1) {
      const next = clean.slice(0, 6).split('')
      setDigits([...next, ...Array(6 - next.length).fill('')])
      refs.current[Math.min(5, next.length)]?.focus()
      return
    }
    const next = [...digits]
    next[i] = clean
    setDigits(next)
    setError(null)
    if (clean && i < 5) refs.current[i + 1]?.focus()
  }

  const verify = async () => {
    const code = digits.join('')
    if (code.length !== 6) return setError('Enter all 6 digits from your authenticator app.')
    if (code === '000000') return setError('That code didn’t match. Check the time on your phone and try again.')
    setBusy(true)
    try {
      await new Promise((r) => setTimeout(r, 500))
      await onEnabled()
      setCodes(newRecoveryCodes())
      setStep('codes')
    } catch {
      /* hook toasts */
    } finally {
      setBusy(false)
    }
  }

  const grouped = secret.match(/.{1,4}/g)!.join(' ')

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent size="md" title="Set up two-factor authentication" description={step === 'codes' ? 'Two-factor authentication is on. Save your recovery codes.' : `Step ${step === 'scan' ? 1 : 2} of 2`}>
        {step === 'scan' && (
          <>
            <DialogBody>
              <p className="text-sm">Scan this code with an authenticator app such as Google Authenticator, 1Password or Microsoft Authenticator.</p>
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                <QrPlaceholder seed={secret} />
                <div className="min-w-0 space-y-2 text-sm">
                  <div className="font-medium">Can’t scan it?</div>
                  <p className="text-muted-foreground">Enter this setup key manually:</p>
                  <code className="block break-all rounded-lg bg-muted px-2.5 py-2 font-mono text-[13px] tracking-wider">{grouped}</code>
                  <p className="text-xs text-muted-foreground">Account: {profile?.email}</p>
                </div>
              </div>
            </DialogBody>
            <DialogFooter>
              <Button variant="ghost" onClick={() => close(false)}>Cancel</Button>
              <Button onClick={() => { setStep('verify'); setTimeout(() => refs.current[0]?.focus(), 50) }}>Next</Button>
            </DialogFooter>
          </>
        )}
        {step === 'verify' && (
          <form onSubmit={(e) => { e.preventDefault(); verify() }}>
            <DialogBody>
              <p className="text-sm">Enter the 6-digit code shown in your authenticator app.</p>
              <div className="flex justify-center gap-2" role="group" aria-label="Verification code">
                {digits.map((d, i) => (
                  <input
                    key={i}
                    ref={(el) => { refs.current[i] = el }}
                    value={d}
                    inputMode="numeric"
                    autoComplete={i === 0 ? 'one-time-code' : 'off'}
                    maxLength={6}
                    aria-label={`Digit ${i + 1}`}
                    onChange={(e) => setDigit(i, e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Backspace' && !d && i > 0) refs.current[i - 1]?.focus() }}
                    className={cn('h-12 w-10 rounded-[10px] border bg-surface text-center font-mono text-lg font-semibold focus-visible:outline-2 focus-visible:outline-ring sm:w-11', error ? 'border-danger' : 'border-input')}
                  />
                ))}
              </div>
              {error && <p role="alert" className="text-center text-sm font-medium text-danger">{error}</p>}
              <p className="text-center text-xs text-muted-foreground">Demo: any 6 digits work except 000000.</p>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setStep('scan')}>Back</Button>
              <Button type="submit" loading={busy}>Verify and turn on</Button>
            </DialogFooter>
          </form>
        )}
        {step === 'codes' && (
          <>
            <DialogBody><RecoveryCodes codes={codes} /></DialogBody>
            <DialogFooter><Button onClick={() => close(false)}><Check /> I’ve saved my codes</Button></DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function TwoFactorCard() {
  const { profile } = useWorkspace()
  const qc = useQueryClient()
  const update = useUpdate('profiles')
  const [setupOpen, setSetupOpen] = useState(false)
  const [disableOpen, setDisableOpen] = useState(false)
  const [codes, setCodes] = useState<string[] | null>(null)

  const setEnabled = async (v: boolean) => {
    if (!profile) return
    await update.mutateAsync({ id: profile.id, patch: { two_factor_enabled: v } })
    await qc.invalidateQueries({ queryKey: ['profile'] })
  }

  const enabled = !!profile?.two_factor_enabled
  return (
    <SectionCard
      title={<span className="flex items-center gap-2">Two-factor authentication {profile && (enabled ? <Badge variant="success"><ShieldCheck /> On</Badge> : <Badge variant="warning"><ShieldOff /> Off</Badge>)}</span>}
      description="Protect your account with a code from your phone every time you sign in."
    >
      {!profile ? (
        <Skeleton className="h-16 w-full" />
      ) : enabled ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-center">
            <span className="flex size-10 items-center justify-center rounded-xl bg-success-soft"><Smartphone className="size-5" /></span>
            <div className="flex-1">
              <div className="font-medium">Authenticator app</div>
              <div className="text-xs text-muted-foreground">You’ll be asked for a code when signing in on a new device.</div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => { setCodes(newRecoveryCodes()); toast.success('New recovery codes generated', { description: 'Your old codes no longer work.' }) }}><KeyRound /> New recovery codes</Button>
              <Button size="sm" variant="ghost" onClick={() => setDisableOpen(true)}>Turn off</Button>
            </div>
          </div>
          {codes && <RecoveryCodes codes={codes} />}
        </div>
      ) : (
        <div className="flex flex-col gap-3 rounded-xl border border-dashed border-border p-4 sm:flex-row sm:items-center">
          <span className="flex size-10 items-center justify-center rounded-xl bg-warning-soft"><ShieldOff className="size-5" /></span>
          <p className="flex-1 text-sm text-muted-foreground">Your account is protected by a password only. Turn on two-factor authentication to keep customer conversations safe.</p>
          <Button size="sm" onClick={() => setSetupOpen(true)}><ShieldCheck /> Set up 2FA</Button>
        </div>
      )}
      <SetupDialog open={setupOpen} onOpenChange={setSetupOpen} onEnabled={() => setEnabled(true)} />
      <ConfirmDialog
        open={disableOpen}
        onOpenChange={setDisableOpen}
        title="Turn off two-factor authentication?"
        description="Your account will only be protected by your password. Your recovery codes will stop working."
        confirmLabel="Turn off 2FA"
        destructive
        loading={update.isPending}
        onConfirm={() => setEnabled(false).then(() => { setDisableOpen(false); setCodes(null); toast.success('Two-factor authentication turned off') }, () => undefined)}
      />
    </SectionCard>
  )
}
