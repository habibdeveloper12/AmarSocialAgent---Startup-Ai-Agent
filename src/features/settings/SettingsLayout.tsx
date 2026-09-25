import { Bell, Building2, Lock, MessageSquareText, Palette, ShieldCheck, SlidersHorizontal, Tag, Users } from 'lucide-react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useWorkspace } from '@/app/session'
import { PageHeader } from '@/components/common'
import { Select } from '@/components/ui/form-controls'
import { roleAtLeast } from '@shared/rls.ts'
import type { Role } from '@shared/types.ts'
import type { Permission } from '@/lib/permissions'
import { cn } from '@/lib/utils'

interface NavItem {
  to: string
  label: string
  icon: typeof Bell
  group: 'Workspace' | 'Personal' | 'Agency'
  /** Editing requires this permission; the page is still viewable read-only. */
  permission?: Permission
  /** Editing requires at least this role (tables without a named permission). */
  min?: Role
  agencyOnly?: boolean
}

const NAV: NavItem[] = [
  { to: '/settings', label: 'Workspace profile', icon: Building2, group: 'Workspace', permission: 'settings.manage' },
  { to: '/settings/team', label: 'Team members', icon: Users, group: 'Workspace', permission: 'team.manage' },
  { to: '/settings/saved-replies', label: 'Saved replies', icon: MessageSquareText, group: 'Workspace', min: 'manager' },
  { to: '/settings/tags', label: 'Tags', icon: Tag, group: 'Workspace', min: 'manager' },
  { to: '/settings/properties', label: 'Contact properties', icon: SlidersHorizontal, group: 'Workspace', permission: 'settings.manage' },
  { to: '/settings/notifications', label: 'Notifications', icon: Bell, group: 'Personal' },
  { to: '/settings/security', label: 'Security', icon: ShieldCheck, group: 'Personal' },
  { to: '/settings/white-label', label: 'White-label', icon: Palette, group: 'Agency', permission: 'whitelabel.manage', agencyOnly: true },
]

export function SettingsLayout() {
  const { can, agency, role } = useWorkspace()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const items = NAV.filter((n) => !n.agencyOnly || agency)
  const current = items.find((n) => n.to === pathname.replace(/\/$/, ''))?.to ?? '/settings'
  const groups = [...new Set(items.map((n) => n.group))]

  return (
    <>
      <PageHeader title="Settings" description="Customise your workspace, team, notifications and security." />
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Mobile / tablet: select */}
        <div className="lg:hidden">
          <Select
            aria-label="Settings section"
            value={current}
            onValueChange={(v) => navigate(v)}
            options={items.map((n) => ({ value: n.to, label: n.label }))}
          />
        </div>
        {/* Desktop: sub-nav */}
        <nav aria-label="Settings" className="hidden w-56 shrink-0 lg:sticky lg:top-20 lg:block">
          {groups.map((g) => (
            <div key={g} className="mb-4">
              <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{g}</div>
              <ul className="space-y-0.5">
                {items.filter((n) => n.group === g).map((n) => {
                  const locked = (n.permission && !can(n.permission)) || (n.min && !roleAtLeast(role, n.min))
                  return (
                    <li key={n.to}>
                      <NavLink
                        to={n.to}
                        end
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                            isActive ? 'bg-primary-soft text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                          )
                        }
                      >
                        <n.icon className="size-4 shrink-0" />
                        <span className="flex-1 truncate">{n.label}</span>
                        {locked && <Lock className="size-3.5 opacity-70" aria-label="View only" />}
                      </NavLink>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="min-w-0 flex-1">
          <Outlet />
        </div>
      </div>
    </>
  )
}
