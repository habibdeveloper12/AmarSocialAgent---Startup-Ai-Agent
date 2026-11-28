import { useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { ArrowRight, Bot, Inbox, Megaphone, Phone, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { DEMO_PASSWORD, DEMO_USERS } from '@shared/demoUsers.ts'
import { Logo } from '@/app/shell/Sidebar'
import { useSession } from '@/app/session'
import { DEMO_LOGINS, DEMO_SUPERADMIN } from '@/data/backend'
import { Button } from '@/components/ui/button'
import { Avatar, Select } from '@/components/ui/form-controls'
import { Badge, Field, Input } from '@/components/ui/primitives'

function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Link to="/welcome" className="w-fit" aria-label="AmarSocialChat home"><Logo /></Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} AmarSocialChat · Made in Australia</span>
          <Link to="/terms" className="hover:text-foreground hover:underline">Terms</Link>
          <Link to="/privacy" className="hover:text-foreground hover:underline">Privacy</Link>
          <Link to="/data-deletion" className="hover:text-foreground hover:underline">Data deletion</Link>
        </p>
      </div>
      <div className="relative hidden overflow-hidden bg-brand-gradient lg:block">
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(circle at 20% 20%, #fff 0, transparent 40%), radial-gradient(circle at 80% 70%, #67ADED 0, transparent 45%)' }} />
        <div className="relative flex h-full flex-col justify-center px-14 text-dark">
          <motion.h2 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-md text-4xl font-extrabold leading-tight tracking-tight">
            Every channel, every conversation, one place.
          </motion.h2>
          <p className="mt-4 max-w-md text-[15px] font-medium leading-relaxed">
            Connect your social and messaging accounts once, then manage posts, comments, DMs, AI chatbots, AI voice calls and ads from a single workspace.
          </p>
          <div className="mt-10 grid max-w-md grid-cols-2 gap-3">
            {[
              { icon: Inbox, t: 'Unified Inbox', d: '13 channels' },
              { icon: Bot, t: 'AI Sales Agent', d: 'Qualifies 24/7' },
              { icon: Phone, t: 'AI Voice Agent', d: 'Speed-to-lead calls' },
              { icon: Megaphone, t: 'Ads Manager', d: 'Meta, Google, TikTok' },
            ].map((x, i) => (
              <motion.div key={x.t} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.07 }} className="rounded-2xl bg-white/55 p-4 shadow-soft backdrop-blur">
                <x.icon className="size-5" />
                <div className="mt-2 text-sm font-bold">{x.t}</div>
                <div className="text-xs font-medium">{x.d}</div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function LoginPage() {
  const { backend, user } = useSession()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState<string | null>(null)
  const from = (location.state as { from?: string } | null)?.from ?? '/'
  // Where the current sign-in should land: the session updates (and re-renders this page) before signIn resolves.
  const [target, setTarget] = useState<string | null>(null)
  if (user) return <Navigate to={target ?? from} replace />

  const signIn = async (em: string, pw: string, key: string, to = from) => {
    setLoading(key)
    setTarget(to)
    try {
      await backend.auth.signIn(em, pw)
      navigate(to, { replace: true })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not log in')
    } finally {
      setLoading(null)
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    signIn(email, password, 'form')
  }

  return (
    <AuthShell>
      <h1 className="text-2xl font-bold tracking-tight">Welcome back</h1>
      <p className="mt-1 text-sm text-muted-foreground">Log in to your workspace.</p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        <Field label="Email" htmlFor="email">
          <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@business.com.au" />
        </Field>
        <Field label={<span className="flex w-full justify-between">Password <Link to="/forgot-password" className="text-xs font-medium text-[#2b6cb0] hover:underline dark:text-accent">Forgot password?</Link></span>} htmlFor="password">
          <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" className="w-full" loading={loading === 'form'}>Log in</Button>
      </form>
      <p className="mt-4 text-center text-sm text-muted-foreground">
        New here? <Link to="/signup" className="font-medium text-[#2b6cb0] hover:underline dark:text-accent">Create an account</Link>
      </p>

      {DEMO_LOGINS && <div className="mt-8 rounded-2xl border border-border bg-surface p-4 shadow-soft">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">Test accounts</span>
          <Badge variant="info">{backend.mode === 'demo' ? 'Demo mode' : 'Demo business'}</Badge>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Log in as each role to test its permissions. These accounts only see the demo businesses.</p>
        <div className="mt-3 space-y-1.5">
          {DEMO_SUPERADMIN && backend.mode === 'supabase' && (
            <button
              onClick={() => signIn(DEMO_SUPERADMIN!.email, DEMO_SUPERADMIN!.password, 'superadmin', '/admin')}
              disabled={!!loading}
              className="group flex w-full items-center gap-3 rounded-xl border border-dashed border-primary/60 bg-primary-soft/60 px-2 py-1.5 text-left transition hover:bg-primary-soft disabled:opacity-60"
            >
              <span className="flex size-7.5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"><ShieldCheck className="size-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">Platform super-admin</span>
                <span className="block truncate text-xs text-muted-foreground">All businesses · this computer only</span>
              </span>
              <Badge variant="primary">Superadmin</Badge>
              <ArrowRight className={`size-4 text-muted-foreground transition group-hover:translate-x-0.5 ${loading === 'superadmin' ? 'animate-pulse' : ''}`} />
            </button>
          )}
          {DEMO_USERS.map((u) => (
            <button
              key={u.email}
              onClick={() => signIn(u.email, DEMO_PASSWORD, u.email)}
              disabled={!!loading}
              className="group flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition hover:bg-muted disabled:opacity-60"
            >
              <Avatar name={u.name} size={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{u.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{u.title}</span>
              </span>
              <Badge variant="outline" className="capitalize">{u.role}</Badge>
              <ArrowRight className={`size-4 text-muted-foreground transition group-hover:translate-x-0.5 ${loading === u.email ? 'animate-pulse' : ''}`} />
            </button>
          ))}
        </div>
      </div>}
    </AuthShell>
  )
}

export function SignUpPage() {
  const { backend } = useSession()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const u = await backend.auth.signUp(email, password, name)
      if (u) {
        toast.success('Account created — welcome!')
        navigate('/onboarding')
      } else {
        toast.success('Check your email', { description: `We sent a confirmation link to ${email}. Click it to finish creating your account.`, duration: 10000 })
        navigate('/login')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not sign up')
    } finally {
      setLoading(false)
    }
  }
  return (
    <AuthShell>
      <h1 className="text-2xl font-bold tracking-tight">Create your account</h1>
      <p className="mt-1 text-sm text-muted-foreground">Start free on the Starter plan. No credit card needed.</p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        <Field label="Full name" htmlFor="name"><Input id="name" required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
        <Field label="Work email" htmlFor="su-email"><Input id="su-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
        <Field label="Password" hint="At least 8 characters, with upper and lower case letters and a number." htmlFor="su-pw"><Input id="su-pw" type="password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></Field>
        <Button type="submit" className="w-full" loading={loading}>Create account</Button>
        <p className="text-center text-xs text-muted-foreground">
          By creating an account you agree to our <Link to="/terms" className="font-medium text-[#2b6cb0] hover:underline dark:text-accent">Terms of Service</Link> and <Link to="/privacy" className="font-medium text-[#2b6cb0] hover:underline dark:text-accent">Privacy Policy</Link>.
        </p>
      </form>
      <p className="mt-4 text-center text-sm text-muted-foreground">
        Already have an account? <Link to="/login" className="font-medium text-[#2b6cb0] hover:underline dark:text-accent">Log in</Link>
      </p>
    </AuthShell>
  )
}

export function ForgotPasswordPage() {
  const { backend } = useSession()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  return (
    <AuthShell>
      <h1 className="text-2xl font-bold tracking-tight">Reset your password</h1>
      {sent ? (
        <p className="mt-3 text-sm text-muted-foreground">If an account exists for <strong className="text-foreground">{email}</strong>, we’ve emailed a reset link.</p>
      ) : (
        <form
          className="mt-6 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault()
            setLoading(true)
            try {
              await backend.auth.resetPassword(email)
              setSent(true)
            } catch (err) {
              toast.error(err instanceof Error ? err.message : 'Could not send reset link')
            } finally {
              setLoading(false)
            }
          }}
        >
          <Field label="Email" htmlFor="fp"><Input id="fp" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Button type="submit" className="w-full" loading={loading}>Send reset link</Button>
        </form>
      )}
      <Link to="/login" className="mt-6 text-sm font-medium text-[#2b6cb0] hover:underline dark:text-accent">← Back to log in</Link>
    </AuthShell>
  )
}

// Reached from the password-reset email: the link signs the user in, then they choose a new password here.
export function ResetPasswordPage() {
  const { user, backend } = useSession()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const mismatch = confirm.length > 0 && confirm !== password
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password !== confirm) return
    setLoading(true)
    try {
      await backend.auth.updatePassword(password)
      toast.success('Password updated')
      navigate('/', { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update password')
    } finally {
      setLoading(false)
    }
  }
  return (
    <AuthShell>
      <h1 className="text-2xl font-bold tracking-tight">Choose a new password</h1>
      {user ? (
        <>
          <p className="mt-1 text-sm text-muted-foreground">For <strong className="text-foreground">{user.email}</strong>.</p>
          <form onSubmit={submit} className="mt-7 space-y-4">
            <Field label="New password" hint="At least 8 characters, with upper and lower case letters and a number." htmlFor="rp-pw"><Input id="rp-pw" type="password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" autoFocus /></Field>
            <Field label="Confirm password" hint={mismatch ? 'Passwords don’t match.' : undefined} htmlFor="rp-pw2"><Input id="rp-pw2" type="password" minLength={8} required value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" /></Field>
            <Button type="submit" className="w-full" loading={loading} disabled={password.length < 8 || password !== confirm}>Update password</Button>
          </form>
        </>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          This reset link has expired or was already used. <Link to="/forgot-password" className="font-medium text-[#2b6cb0] hover:underline dark:text-accent">Request a new one</Link>.
        </p>
      )}
    </AuthShell>
  )
}

const INDUSTRIES =['Dental', 'Medical & allied health', 'Beauty & wellness', 'Solar & energy', 'Trades & home services', 'Real estate', 'Hospitality', 'Retail & e-commerce', 'Education', 'Marketing agency', 'Other'].map((v) => ({ value: v, label: v }))
const TIMEZONES = ['Australia/Sydney', 'Australia/Melbourne', 'Australia/Brisbane', 'Australia/Adelaide', 'Australia/Perth', 'Australia/Darwin', 'Australia/Hobart', 'Pacific/Auckland', 'Asia/Dhaka', 'Asia/Kolkata', 'Asia/Singapore', 'Europe/London', 'America/New_York']
  .map((v) => ({ value: v, label: v.replace('_', ' ').replace('/', ' / ') }))

export function OnboardingPage() {
  const { user, workspaces, signOut, backend, isPlatformAdmin } = useSession()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const [businessName, setBusinessName] = useState('')
  const [industry, setIndustry] = useState('Other')
  const [timezone, setTimezone] = useState(TIMEZONES.some((t) => t.value === browserTz) ? browserTz : 'Australia/Sydney')
  const [loading, setLoading] = useState(false)
  if (!user) return <Navigate to="/login" replace />
  if (workspaces.length) return <Navigate to="/" replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      await backend.invoke('onboard', { businessName: businessName.trim(), industry, timezone })
      await qc.invalidateQueries()
      toast.success(`${businessName.trim()} is ready`, { description: 'You’re on the free Starter plan. Connect your first channel to begin.' })
      navigate('/channels', { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create your business')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell>
      <h1 className="text-2xl font-bold tracking-tight">Set up your business</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        This creates your workspace for <strong className="text-foreground">{user.email}</strong>. Invited by a team? Ask them to add you instead.
      </p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        <Field label="Business name" htmlFor="ob-name"><Input id="ob-name" required minLength={2} value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="e.g. Harbour Smile Dental" autoFocus /></Field>
        <Field label="Industry"><Select value={industry} onValueChange={setIndustry} options={INDUSTRIES} aria-label="Industry" /></Field>
        <Field label="Time zone" hint="Used for business hours and scheduling posts."><Select value={timezone} onValueChange={setTimezone} options={TIMEZONES} aria-label="Time zone" /></Field>
        <Button type="submit" className="w-full" loading={loading} disabled={businessName.trim().length < 2}>Create my workspace<ArrowRight /></Button>
      </form>
      <div className="mt-4 flex gap-2">
        {isPlatformAdmin && <Button variant="outline" size="sm" onClick={() => navigate('/admin')}><ShieldCheck />Platform admin</Button>}
        <Button variant="ghost" size="sm" onClick={() => signOut()}>Log out</Button>
      </div>
    </AuthShell>
  )
}
