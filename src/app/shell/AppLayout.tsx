import { AnimatePresence, motion } from 'framer-motion'
import { Loader2 } from 'lucide-react'
import { Suspense, useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Sheet, SheetContent } from '@/components/ui/overlays'
import { useRealtimeInvalidate } from '@/data/hooks'
import { useSession } from '../session'
import { CommandPalette } from './CommandPalette'
import { NewWorkspaceDialog } from './NewWorkspaceDialog'
import { Logo, Sidebar, SidebarNav } from './Sidebar'
import { Topbar } from './Topbar'

const COLLAPSE_KEY = 'asc-sidebar-collapsed'

export function PageLoader() {
  return (
    <div className="flex h-[60vh] items-center justify-center text-muted-foreground">
      <Loader2 className="size-6 animate-spin" />
    </div>
  )
}

function RealtimeBridge() {
  const navigate = useNavigate()
  useRealtimeInvalidate(
    ['conversations', 'messages', 'comments', 'calls', 'notifications', 'posts', 'post_targets', 'handoff_events', 'lead_submissions', 'ad_alerts', 'contacts'],
    (table, row, type) => {
      if (table === 'notifications' && type === 'INSERT' && row?.type === 'handoff') {
        toast.warning(row.title, { description: row.body, action: row.link ? { label: 'Open', onClick: () => navigate(row.link) } : undefined })
      }
    },
  )
  return null
}

export function AppLayout() {
  const { user, workspace, loadingWorkspace } = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1'
    } catch {
      return false
    }
  })
  const [mobileNav, setMobileNav] = useState(false)
  const [palette, setPalette] = useState(false)
  const [newWs, setNewWs] = useState(false)

  useEffect(() => {
    const nav = (e: Event) => navigate((e as CustomEvent<string>).detail)
    const ws = () => setNewWs(true)
    window.addEventListener('asc:navigate', nav)
    window.addEventListener('asc:new-workspace', ws)
    return () => {
      window.removeEventListener('asc:navigate', nav)
      window.removeEventListener('asc:new-workspace', ws)
    }
  }, [navigate])

  // Signed-out visitors to the bare domain see the marketing page; deep links still go to login.
  if (!user) return location.pathname === '/' ? <Navigate to="/welcome" replace /> : <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (loadingWorkspace) return <PageLoader />
  if (!workspace) return <Navigate to="/onboarding" replace />

  const toggle = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1')
      } catch {
        /* ignore */
      }
      return !c
    })
  }
  // Full-bleed pages manage their own padding/scroll (three-panel inbox, flow builders).
  const fullBleed = /^\/(inbox|ai-agents\/[^/]+\/flow|voice\/agents\/[^/]+\/flow)/.test(location.pathname)

  return (
    <div className="flex min-h-dvh bg-background">
      <RealtimeBridge />
      <Sidebar collapsed={collapsed} onToggle={toggle} />
      <Sheet open={mobileNav} onOpenChange={setMobileNav}>
        <SheetContent side="left" width="max-w-[280px]" title={<Logo />}>
          <div className="pt-3">
            <SidebarNav onNavigate={() => setMobileNav(false)} />
          </div>
        </SheetContent>
      </Sheet>
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMobileNav={() => setMobileNav(true)} onOpenPalette={() => setPalette(true)} />
        <main className={fullBleed ? 'min-h-0 flex-1' : 'mx-auto w-full max-w-[1480px] flex-1 px-4 py-6 lg:px-8 lg:py-8'}>
          <AnimatePresence mode="wait">
            <motion.div
              key={workspace.id + location.pathname.split('/').slice(0, 2).join('/')}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className={fullBleed ? 'h-full' : undefined}
            >
              <Suspense fallback={<PageLoader />}>
                <Outlet />
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <CommandPalette open={palette} onOpenChange={setPalette} />
      <NewWorkspaceDialog open={newWs} onOpenChange={setNewWs} />
    </div>
  )
}
