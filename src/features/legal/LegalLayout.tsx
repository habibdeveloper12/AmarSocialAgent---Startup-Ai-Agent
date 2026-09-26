import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Logo } from '@/app/shell/Sidebar'
import { cn } from '@/lib/utils'
import { COMPANY } from './company'

const DOCS = [
  { to: '/terms', label: 'Terms of Service' },
  { to: '/privacy', label: 'Privacy Policy' },
  { to: '/data-deletion', label: 'Data deletion' },
]

export function LegalLayout({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link to="/login" aria-label={`${COMPANY.product} home`}><Logo /></Link>
          <nav aria-label="Legal documents" className="flex flex-wrap gap-1">
            {DOCS.map((d) => (
              <NavLink key={d.to} to={d.to} className={({ isActive }) => cn('rounded-lg px-3 py-1.5 text-sm font-medium transition', isActive ? 'bg-primary-soft text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
                {d.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated {COMPANY.lastUpdated}</p>
        {intro && <div className="mt-6 text-[15px] leading-7">{intro}</div>}
        <div className="legal-prose mt-8 space-y-8 text-[15px] leading-7">{children}</div>
      </main>
      <footer className="border-t border-border py-6 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} {COMPANY.entity}{COMPANY.abn ? ` · ABN ${COMPANY.abn}` : ''} · Contact <a className="text-[#2b6cb0] hover:underline dark:text-accent" href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>
      </footer>
    </div>
  )
}

export function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 space-y-3">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  )
}

export function List({ items }: { items: ReactNode[] }) {
  return <ul className="list-disc space-y-1.5 pl-5 marker:text-muted-foreground">{items.map((it, i) => <li key={i}>{it}</li>)}</ul>
}

export const Mail = ({ to = COMPANY.email }: { to?: string }) => (
  <a className="font-medium text-[#2b6cb0] hover:underline dark:text-accent" href={`mailto:${to}`}>{to}</a>
)
