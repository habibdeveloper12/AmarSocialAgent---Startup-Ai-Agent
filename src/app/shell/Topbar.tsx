import { useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Bell, Building2, Check, ChevronsUpDown, FlaskConical, LogOut, Megaphone, MessageCircle, MessageSquareText, Menu, Moon, Phone, Plus, Search, Settings, ShieldCheck, Sun, User,
} from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { f } from '@shared/db.ts'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/form-controls'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, Popover, PopoverContent, PopoverTrigger, Tooltip,
} from '@/components/ui/overlays'
import { Badge, Kbd } from '@/components/ui/primitives'
import { useInvoke, useList, useUpdate } from '@/data/hooks'
import { DEMO_TOOLS } from '@/data/backend'
import { fmt, cn } from '@/lib/utils'
import { permissionHint } from '@/lib/permissions'
import { useSession, useWorkspace } from '../session'
import { useTheme } from '../theme'

function WorkspaceSwitcher() {
  const { workspaces, workspace, switchWorkspace, agency } = useWorkspace()
  const qc = useQueryClient()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex min-w-0 items-center gap-2.5 rounded-[10px] border border-border/70 bg-surface py-1.5 pl-1.5 pr-2.5 text-left transition hover:bg-muted">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-dark" style={{ background: workspace.brand_colour }}>
            {workspace.name.slice(0, 1)}
          </span>
          <span className="hidden min-w-0 sm:block">
            <span className="block max-w-[180px] truncate text-sm font-semibold leading-tight">{workspace.name}</span>
            {agency && <span className="block max-w-[180px] truncate text-[11px] leading-tight text-muted-foreground">{agency.name}</span>}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuLabel>{agency ? `Agency · ${agency.name}` : 'Workspaces'}</DropdownMenuLabel>
        {workspaces.map((w) => (
          <DropdownMenuItem
            key={w.id}
            onSelect={() => {
              switchWorkspace(w.id)
              qc.removeQueries({ predicate: (q) => q.queryKey[1] !== undefined && q.queryKey[1] !== w.id && q.queryKey[0] !== 'workspaces' })
            }}
          >
            <span className="flex size-7 items-center justify-center rounded-lg text-xs font-bold text-dark" style={{ background: w.brand_colour }}>{w.name.slice(0, 1)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-foreground">{w.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{w.industry}</span>
            </span>
            {w.id === workspace.id && <Check className="!text-primary" />}
          </DropdownMenuItem>
        ))}
        {agency && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => window.dispatchEvent(new CustomEvent('asc:new-workspace'))}>
              <Plus /> Add client workspace
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => window.dispatchEvent(new CustomEvent('asc:navigate', { detail: '/settings?tab=whitelabel' }))}>
              <Building2 /> Agency white-label
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function SimulateMenu() {
  const { can } = useWorkspace()
  const navigate = useNavigate()
  const sim = useInvoke<any>('simulate', {
    invalidate: ['conversations', 'messages', 'comments', 'calls', 'contacts', 'notifications', 'lead_submissions', 'lead_forms', 'comment_rules'],
  })
  const run = (kind: 'message' | 'comment' | 'call' | 'lead') =>
    sim.mutate(
      { kind },
      {
        onSuccess: (r) => {
          const label = { message: 'Inbound message received', comment: 'New comment received', call: 'Call completed', lead: 'New ad lead received' }[kind]
          const to = kind === 'message' ? `/inbox/${r?.conversation?.id ?? ''}` : kind === 'comment' ? '/comments' : kind === 'call' ? `/voice/calls/${r?.id ?? ''}` : `/contacts/${r?.contact?.id ?? ''}`
          toast.success(label, { action: { label: 'View', onClick: () => navigate(to) } })
        },
      },
    )
  const disabled = !can('simulate.run')
  return (
    <DropdownMenu>
      <Tooltip content={disabled ? permissionHint('simulate.run') : 'Simulate events for demos'}>
        <DropdownMenuTrigger asChild disabled={disabled}>
          <Button variant="soft" size="sm" loading={sim.isPending} className="hidden md:inline-flex">
            <FlaskConical /> Simulate
          </Button>
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent className="w-60">
        <DropdownMenuLabel>Demo simulations</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => run('message')}><MessageCircle /> Simulate inbound message</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run('comment')}><MessageSquareText /> Simulate comment</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run('call')}><Phone /> Simulate call</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run('lead')}><Megaphone /> Simulate new ad lead</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Notifications() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const { data = [] } = useList('notifications', { order: [{ column: 'created_at', ascending: false }], limit: 30 })
  const update = useUpdate('notifications')
  const unread = data.filter((n) => !n.read)
  const markAll = () => unread.forEach((n) => update.mutate({ id: n.id, patch: { read: true } }))
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className="relative flex size-9 items-center justify-center rounded-[10px] text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label={`Notifications${unread.length ? `, ${unread.length} unread` : ''}`}>
          <Bell className="size-[18px]" />
          <AnimatePresence>
            {unread.length > 0 && (
              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-4 text-primary-foreground">
                {unread.length > 9 ? '9+' : unread.length}
              </motion.span>
            )}
          </AnimatePresence>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[360px] p-0">
        <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
          <span className="text-sm font-semibold">Notifications</span>
          {unread.length > 0 && <button onClick={markAll} className="text-xs font-medium text-[#2b6cb0] hover:underline dark:text-accent">Mark all as read</button>}
        </div>
        <div className="max-h-[420px] overflow-y-auto p-1.5">
          {data.length === 0 && <p className="px-3 py-8 text-center text-sm text-muted-foreground">You’re all caught up 🎉</p>}
          {data.map((n) => (
            <button
              key={n.id}
              onClick={() => {
                if (!n.read) update.mutate({ id: n.id, patch: { read: true } })
                if (n.link) navigate(n.link)
                setOpen(false)
              }}
              className="flex w-full gap-3 rounded-lg px-2.5 py-2.5 text-left transition hover:bg-muted"
            >
              <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-primary')} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{n.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{n.body}</span>
                <span className="mt-0.5 block text-[11px] text-muted-foreground">{fmt.relative(n.created_at)}</span>
              </span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function UserMenu() {
  const { profile, role, signOut, user, backend, isPlatformAdmin } = useSession()
  const { resolved, toggle } = useTheme()
  const navigate = useNavigate()
  const name = profile?.full_name || user?.email || 'You'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="rounded-full focus-visible:outline-2 focus-visible:outline-ring" aria-label="Account menu">
          <Avatar name={name} size={34} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64">
        <div className="flex items-center gap-3 px-2.5 py-2">
          <Avatar name={name} size={36} />
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{name}</div>
            <div className="truncate text-xs text-muted-foreground">{user?.email}</div>
          </div>
        </div>
        <div className="flex gap-1.5 px-2.5 pb-2">
          {role && <Badge variant="primary" className="capitalize">{role}</Badge>}
          {backend.mode === 'demo' && <Badge variant="info">Demo mode</Badge>}
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate('/settings?tab=profile')}><User /> My profile</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => navigate('/settings')}><Settings /> Workspace settings</DropdownMenuItem>
        {isPlatformAdmin && <DropdownMenuItem onSelect={() => navigate('/admin')}><ShieldCheck /> Platform admin</DropdownMenuItem>}
        <DropdownMenuItem onSelect={(e) => { e.preventDefault(); toggle() }}>
          {resolved === 'dark' ? <Sun /> : <Moon />} {resolved === 'dark' ? 'Light mode' : 'Dark mode'}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => signOut().then(() => navigate('/login'))}><LogOut /> Log out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function Topbar({ onOpenMobileNav, onOpenPalette }: { onOpenMobileNav: () => void; onOpenPalette: () => void }) {
  const { resolved, toggle } = useTheme()
  const { workspaceId } = useWorkspace()
  // Keep an eye on handoffs so the badge reflects conversations waiting on a human.
  useList('conversations', { filters: [f.eq('needs_human', true), f.neq('status', 'closed')] }, { key: ['needs-human', workspaceId] })
  return (
    <header className="glass sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border/70 px-4 sm:gap-3 lg:px-6">
      <button onClick={onOpenMobileNav} className="flex size-9 items-center justify-center rounded-[10px] hover:bg-muted lg:hidden" aria-label="Open navigation">
        <Menu className="size-5" />
      </button>
      <WorkspaceSwitcher />
      <button
        onClick={onOpenPalette}
        className="ml-1 hidden h-9 max-w-md flex-1 items-center gap-2 rounded-[10px] border border-border/70 bg-muted/60 px-3 text-sm text-muted-foreground transition hover:bg-muted md:flex"
      >
        <Search className="size-4" />
        <span className="flex-1 text-left">Search contacts, conversations, pages…</span>
        <Kbd>Ctrl</Kbd>
        <Kbd>K</Kbd>
      </button>
      <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
        <button onClick={onOpenPalette} className="flex size-9 items-center justify-center rounded-[10px] text-muted-foreground hover:bg-muted md:hidden" aria-label="Search">
          <Search className="size-[18px]" />
        </button>
        {DEMO_TOOLS && <SimulateMenu />}
        <Tooltip content={resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
          <button onClick={toggle} className="flex size-9 items-center justify-center rounded-[10px] text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label="Toggle colour theme">
            {resolved === 'dark' ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
          </button>
        </Tooltip>
        <Notifications />
        <UserMenu />
      </div>
    </header>
  )
}
