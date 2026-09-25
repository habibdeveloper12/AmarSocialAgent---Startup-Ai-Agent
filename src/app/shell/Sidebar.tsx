import { motion } from 'framer-motion'
import { ChevronsLeft, ChevronsRight } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { f } from '@shared/db.ts'
import { Tooltip } from '@/components/ui/overlays'
import { useList } from '@/data/hooks'
import { cn } from '@/lib/utils'
import { NAV } from '../nav'
import { useSession } from '../session'

export function Logo({ collapsed, name }: { collapsed?: boolean; name?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <defs>
          <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#F57722" />
            <stop offset="1" stopColor="#FF9D2A" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill="url(#lg)" />
        <path d="M9 11.5A3.5 3.5 0 0 1 12.5 8h7A3.5 3.5 0 0 1 23 11.5v5a3.5 3.5 0 0 1-3.5 3.5H15l-4.5 4v-4.3A3.5 3.5 0 0 1 9 16.5z" fill="#393939" />
        <circle cx="13" cy="14" r="1.4" fill="#FF9D2A" />
        <circle cx="16" cy="14" r="1.4" fill="#FF9D2A" />
        <circle cx="19" cy="14" r="1.4" fill="#FF9D2A" />
      </svg>
      {!collapsed && <span className="truncate text-[15px] font-bold tracking-tight">{name ?? 'AmarSocialChat'}</span>}
    </div>
  )
}

function useBadges() {
  const unread = useList('conversations', { filters: [f.neq('status', 'closed'), f.gte('unread_count', 1)] }, { key: ['badge-unread'] })
  const comments = useList('comments', { filters: [f.eq('status', 'unreplied'), f.eq('is_own', false)] }, { key: ['badge-comments'] })
  return { inbox: unread.data?.length ?? 0, comments: comments.data?.length ?? 0, needs_human: 0 }
}

export function SidebarNav({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const badges = useBadges()
  return (
    <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-3 pb-4">
      {NAV.map((g) => (
        <div key={g.group}>
          {!collapsed ? (
            <div className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{g.group}</div>
          ) : (
            <div className="mx-auto mb-2 h-px w-6 bg-border" />
          )}
          <ul className="space-y-0.5">
            {g.items.map((item) => {
              const badge = item.badgeKey ? badges[item.badgeKey] : 0
              const link = (
                <NavLink
                  to={item.to}
                  end={item.to === '/'}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'group relative flex items-center gap-3 rounded-[10px] px-2.5 py-2 text-sm font-medium transition-colors',
                      isActive ? 'text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                      collapsed && 'justify-center px-0',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-[10px] bg-primary-soft ring-1 ring-primary/25" transition={{ type: 'spring', bounce: 0.15, duration: 0.4 }} />}
                      {isActive && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-primary" />}
                      <item.icon className={cn('relative size-[18px] shrink-0', isActive && 'text-[#c25a12] dark:text-secondary')} />
                      {!collapsed && <span className="relative truncate">{item.label}</span>}
                      {badge > 0 && (
                        <span className={cn('relative ml-auto rounded-full bg-primary px-1.5 text-[11px] font-bold leading-[18px] text-primary-foreground tabular-nums', collapsed && 'absolute -right-0.5 -top-0.5 ml-0 min-w-4 px-1 text-[10px] leading-4')}>
                          {badge > 99 ? '99+' : badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              )
              return <li key={item.to}>{collapsed ? <Tooltip content={item.label} side="right">{link}</Tooltip> : link}</li>
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { agency } = useSession()
  const brandName = agency?.white_label.enabled ? (agency.white_label.app_name ?? undefined) : undefined
  return (
    <motion.aside
      animate={{ width: collapsed ? 72 : 256 }}
      transition={{ type: 'spring', bounce: 0, duration: 0.3 }}
      className="sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border/70 bg-surface lg:flex"
    >
      <div className={cn('flex h-16 items-center px-5', collapsed && 'justify-center px-0')}>
        <Logo collapsed={collapsed} name={brandName} />
      </div>
      <SidebarNav collapsed={collapsed} />
      <div className="border-t border-border/70 p-3">
        <button
          onClick={onToggle}
          className={cn('flex w-full items-center gap-3 rounded-[10px] px-2.5 py-2 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground', collapsed && 'justify-center px-0')}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronsRight className="size-[18px]" /> : <><ChevronsLeft className="size-[18px]" /> Collapse</>}
        </button>
      </div>
    </motion.aside>
  )
}
