// Public marketing page shown at "/" to signed-out visitors (and at /welcome for everyone).
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ArrowRight, Check, ChevronDown, PlayCircle, Sparkles } from 'lucide-react'
import { DEMO_PASSWORD, DEMO_USERS } from '@shared/demoUsers.ts'
import { CHANNELS } from '@shared/channels.ts'
import { Logo } from '@/app/shell/Sidebar'
import { useSession } from '@/app/session'
import { DEMO_LOGINS } from '@/data/backend'
import { ChannelIcon } from '@/components/channel'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import { formatLimit, METRIC_META, METRIC_ORDER, PLANS, priceLabel } from '@/features/billing/catalogue'
import { COMPANY } from '@/features/legal/company'
import { FAQS, FEATURES, LANDING_CHANNELS, SHOWCASE, STEPS } from './content'

function useDemoLogin() {
  const { backend } = useSession()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const start = async () => {
    setLoading(true)
    try {
      await backend.auth.signIn(DEMO_USERS[0].email, DEMO_PASSWORD)
      navigate('/', { replace: true })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not open the demo')
    } finally {
      setLoading(false)
    }
  }
  return { start, loading }
}

function PrimaryCtas({ className }: { className?: string }) {
  const { user } = useSession()
  const demo = useDemoLogin()
  if (user) {
    return (
      <div className={cn('flex flex-wrap items-center gap-3', className)}>
        <Button asChild size="lg"><Link to="/">Open your workspace <ArrowRight /></Link></Button>
      </div>
    )
  }
  return (
    <div className={cn('flex flex-wrap items-center gap-3', className)}>
      <Button asChild size="lg"><Link to="/signup">Start free <ArrowRight /></Link></Button>
      {DEMO_LOGINS && (
        <Button size="lg" variant="outline" loading={demo.loading} onClick={demo.start}>
          {!demo.loading && <PlayCircle />} Try the live demo
        </Button>
      )}
    </div>
  )
}

function Nav() {
  const { user } = useSession()
  return (
    <header className="glass sticky top-0 z-30 border-b border-border/60">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Link to="/welcome" aria-label={`${COMPANY.product} home`}><Logo /></Link>
        <nav className="ml-4 hidden items-center gap-6 text-sm text-muted-foreground md:flex" aria-label="Page sections">
          <a href="#features" className="hover:text-foreground">Features</a>
          <a href="#how" className="hover:text-foreground">How it works</a>
          <a href="#pricing" className="hover:text-foreground">Pricing</a>
          <a href="#faq" className="hover:text-foreground">FAQ</a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <Button asChild size="sm"><Link to="/">Open app</Link></Button>
          ) : (
            <>
              <Button asChild size="sm" variant="ghost"><Link to="/login">Log in</Link></Button>
              <Button asChild size="sm"><Link to="/signup">Start free</Link></Button>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-40 h-[520px] bg-[radial-gradient(60%_60%_at_50%_0%,var(--primary-soft),transparent)]" />
      <div className="relative mx-auto max-w-6xl px-4 pb-10 pt-14 text-center sm:px-6 sm:pt-20">
        <Badge variant="primary" className="mx-auto"><Sparkles className="size-3.5" /> AI that replies, qualifies and books — 24/7</Badge>
        <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-bold leading-[1.1] tracking-tight sm:text-6xl">
          Turn every message into a <span className="bg-brand-gradient bg-clip-text text-transparent">customer</span>.
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base text-muted-foreground sm:text-lg">
          {COMPANY.product} brings your social media, messaging, AI sales and voice agents, CRM and ads into one workspace — so small
          businesses and agencies answer every lead in seconds, not hours.
        </p>
        <PrimaryCtas className="mt-8 justify-center" />
        <p className="mt-3 text-xs text-muted-foreground">Free plan forever · No credit card needed</p>
        <div className="mx-auto mt-12 max-w-5xl overflow-hidden rounded-2xl border border-border bg-surface shadow-lift">
          <img src="/landing/inbox.jpg" alt="The unified inbox with an AI-suggested reply to a customer asking about opening hours" width={1440} height={900} className="block w-full" />
        </div>
      </div>
    </section>
  )
}

function ChannelStrip() {
  return (
    <section className="border-y border-border bg-surface">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <p className="text-center text-sm font-medium text-muted-foreground">Works with the channels your customers already use</p>
        <ul className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
          {LANDING_CHANNELS.map((t) => (
            <li key={t} className="flex items-center gap-2 text-sm">
              <ChannelIcon type={t} size={26} />
              <span className="text-muted-foreground">{CHANNELS[t].shortLabel}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Problem() {
  const points = [
    { stat: 'Minutes, not hours', body: 'Leads go cold fast. Your AI agent answers the moment a message arrives — evenings and weekends included.' },
    { stat: 'One tool, not six', body: 'Stop paying for a separate inbox, scheduler, chatbot, CRM and call tool that never talk to each other.' },
    { stat: 'Your team, focused', body: 'The AI handles the repeat questions, so your people only step in for the conversations that need them.' },
  ]
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
      <h2 className="mx-auto max-w-2xl text-center text-3xl font-bold tracking-tight">Small businesses lose sales in the gaps between apps</h2>
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {points.map((p) => (
          <div key={p.stat} className="rounded-xl border border-border bg-surface p-6 shadow-soft">
            <div className="text-lg font-semibold text-primary">{p.stat}</div>
            <p className="mt-2 text-sm text-muted-foreground">{p.body}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

function Features() {
  return (
    <section id="features" className="scroll-mt-20 bg-surface-2/60 py-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 className="text-center text-3xl font-bold tracking-tight">Everything you need to win and keep customers</h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-muted-foreground">Eight tools that usually cost hundreds a month, working together in one place.</p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-xl border border-border bg-surface p-5 shadow-soft">
              <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary"><Icon className="size-5" /></span>
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Showcase() {
  const [active, setActive] = useState(SHOWCASE[1].key)
  const item = SHOWCASE.find((s) => s.key === active) ?? SHOWCASE[0]
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
      <h2 className="text-center text-3xl font-bold tracking-tight">See it in action</h2>
      <div className="mt-8 flex flex-wrap justify-center gap-2" role="tablist" aria-label="Product screens">
        {SHOWCASE.map((s) => (
          <button
            key={s.key}
            role="tab"
            aria-selected={s.key === active}
            onClick={() => setActive(s.key)}
            className={cn(
              'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
              s.key === active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-surface text-muted-foreground hover:text-foreground',
            )}
          >
            {s.title}
          </button>
        ))}
      </div>
      <p className="mx-auto mt-4 max-w-xl text-center text-sm text-muted-foreground">{item.body}</p>
      <div className="mx-auto mt-6 max-w-5xl overflow-hidden rounded-2xl border border-border bg-surface shadow-lift">
        <img key={item.key} src={item.src} alt={`${item.title} screen`} width={1440} height={900} loading="lazy" className="block w-full" />
      </div>
    </section>
  )
}

function HowItWorks() {
  return (
    <section id="how" className="scroll-mt-20 border-y border-border bg-surface py-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 className="text-center text-3xl font-bold tracking-tight">Live in an afternoon</h2>
        <ol className="mt-10 grid gap-6 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative rounded-xl border border-border p-6">
              <span className="grid size-9 place-items-center rounded-full bg-brand-gradient text-sm font-bold text-dark">{i + 1}</span>
              <h3 className="mt-4 font-semibold">{s.title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function Pricing() {
  return (
    <section id="pricing" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6">
      <h2 className="text-center text-3xl font-bold tracking-tight">Simple pricing that grows with you</h2>
      <p className="mx-auto mt-3 max-w-xl text-center text-muted-foreground">Prices in AUD per month, excluding GST. Save 20% with annual billing. Cancel any time.</p>
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {PLANS.map((p) => (
          <div key={p.id} className={cn('relative flex flex-col rounded-xl border bg-surface p-5 shadow-soft', p.popular ? 'border-primary ring-2 ring-primary/30' : 'border-border')}>
            {p.popular && <Badge variant="primary" className="absolute -top-2.5 left-5">Most popular</Badge>}
            <h3 className="font-semibold">{p.name}</h3>
            <p className="mt-1 min-h-10 text-xs text-muted-foreground">{p.tagline}</p>
            <div className="mt-4 flex items-baseline gap-1">
              <span className="text-3xl font-bold">{priceLabel(p.monthly, 'AUD')}</span>
              {p.monthly > 0 && <span className="text-sm text-muted-foreground">/month</span>}
            </div>
            <ul className="mt-5 flex-1 space-y-2 text-sm">
              {METRIC_ORDER.map((m) => (
                <li key={m} className="flex items-start gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                  <span><strong className="font-semibold">{formatLimit(p.limits[m])}</strong> {METRIC_META[m].unit}</span>
                </li>
              ))}
            </ul>
            <Button asChild className="mt-6 w-full" variant={p.popular ? 'default' : 'outline'}>
              <Link to="/signup">{p.monthly === 0 ? 'Start free' : `Choose ${p.name}`}</Link>
            </Button>
          </div>
        ))}
      </div>
    </section>
  )
}

function Faq() {
  return (
    <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 pb-16 sm:px-6">
      <h2 className="text-center text-3xl font-bold tracking-tight">Questions, answered</h2>
      <div className="mt-8 space-y-3">
        {FAQS.map((f) => (
          <details key={f.q} className="group rounded-xl border border-border bg-surface p-4 shadow-soft">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
              {f.q}
              <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <p className="mt-3 text-sm text-muted-foreground">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

function FinalCta() {
  const { user } = useSession()
  const demo = useDemoLogin()
  return (
    <section className="px-4 pb-16 sm:px-6">
      <div className="mx-auto max-w-5xl rounded-2xl bg-brand-gradient px-6 py-12 text-center text-dark shadow-lift">
        <h2 className="text-3xl font-bold tracking-tight">Answer every customer in seconds</h2>
        <p className="mx-auto mt-3 max-w-xl text-dark/80">Set up your free workspace today, or explore a fully set-up business in the live demo.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg" variant="secondary" className="bg-surface text-foreground hover:bg-surface/90"><Link to="/signup">Start free <ArrowRight /></Link></Button>
          {DEMO_LOGINS && !user && (
            <Button size="lg" variant="outline" className="border-dark/40 bg-transparent text-dark hover:bg-surface/20" loading={demo.loading} onClick={demo.start}>
              {!demo.loading && <PlayCircle />} Try the live demo
            </Button>
          )}
        </div>
      </div>
    </section>
  )
}

function Footer() {
  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-3">
          <Logo />
          <span>© {new Date().getFullYear()} {COMPANY.entity}</span>
        </div>
        <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Legal">
          <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link to="/terms" className="hover:text-foreground">Terms</Link>
          <Link to="/data-deletion" className="hover:text-foreground">Data deletion</Link>
          <a href={`mailto:${COMPANY.email}`} className="hover:text-foreground">Contact</a>
        </nav>
      </div>
    </footer>
  )
}

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <Nav />
      <main>
        <Hero />
        <ChannelStrip />
        <Problem />
        <Features />
        <Showcase />
        <HowItWorks />
        <Pricing />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </div>
  )
}
