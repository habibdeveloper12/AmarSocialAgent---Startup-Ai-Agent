// Unified Inbox: three panels on desktop, two on tablet (profile in a sheet), one on mobile.

import { AnimatePresence, motion } from 'framer-motion'
import { useState } from 'react'
import { Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Sheet, SheetContent } from '@/components/ui/overlays'
import { useRow } from '@/data/hooks'
import { ContactPanel } from './ContactPanel'
import { ConversationList } from './ConversationList'
import { useLayout } from './lib'
import { NoConversationSelected, Thread } from './Thread'

const PROFILE_KEY = 'asc-inbox-profile'

export default function InboxModule() {
  return (
    <Routes>
      <Route index element={<InboxLayout />} />
      <Route path=":conversationId" element={<InboxLayout />} />
    </Routes>
  )
}

function InboxLayout() {
  const { conversationId = null } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const layout = useLayout()
  const replayFrom = (location.state as { replayFrom?: string } | null)?.replayFrom ?? null

  const [profilePinned, setProfilePinned] = useState(() => {
    try {
      return localStorage.getItem(PROFILE_KEY) !== '0'
    } catch {
      return true
    }
  })
  const [sheetOpen, setSheetOpen] = useState(false)
  const convQ = useRow('conversations', conversationId)

  const toggleProfile = () => {
    if (layout !== 'desktop') return setSheetOpen((o) => !o)
    setProfilePinned((p) => {
      try {
        localStorage.setItem(PROFILE_KEY, p ? '0' : '1')
      } catch {
        /* ignore */
      }
      return !p
    })
  }
  const select = (id: string) => navigate(`/inbox/${id}`)
  const back = () => navigate('/inbox')

  const thread = conversationId ? (
    <Thread
      key={conversationId}
      conversationId={conversationId}
      onBack={layout === 'mobile' ? back : undefined}
      onToggleProfile={toggleProfile}
      profileOpen={layout === 'desktop' ? profilePinned : sheetOpen}
      replayFrom={replayFrom}
    />
  ) : (
    <NoConversationSelected />
  )

  const profile = conversationId && <ContactPanel contactId={convQ.data?.contact_id} conversationId={conversationId} onNavigate={() => setSheetOpen(false)} />

  return (
    <div className="flex h-[calc(100dvh-4rem)] min-h-0 overflow-hidden">
      {layout === 'mobile' ? (
        <AnimatePresence mode="popLayout" initial={false}>
          {conversationId ? (
            <motion.div key="thread" className="h-full w-full" initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ duration: 0.2 }}>
              {thread}
            </motion.div>
          ) : (
            <motion.div key="list" className="h-full w-full" initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -40, opacity: 0 }} transition={{ duration: 0.2 }}>
              <ConversationList selectedId={null} onSelect={select} />
            </motion.div>
          )}
        </AnimatePresence>
      ) : (
        <>
          <aside className="h-full w-[320px] shrink-0 border-r border-border/70 xl:w-[360px]" aria-label="Conversations">
            <ConversationList selectedId={conversationId} onSelect={select} />
          </aside>
          <section className="h-full min-w-0 flex-1" aria-label="Conversation">{thread}</section>
          <AnimatePresence initial={false}>
            {layout === 'desktop' && profilePinned && conversationId && (
              <motion.aside
                key="profile"
                aria-label="Contact profile"
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 340, opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 380, damping: 38 }}
                className="h-full shrink-0 overflow-hidden border-l border-border/70 bg-surface"
              >
                <div className="h-full w-[340px] overflow-y-auto">{profile}</div>
              </motion.aside>
            )}
          </AnimatePresence>
        </>
      )}

      {layout !== 'desktop' && (
        <Sheet open={sheetOpen && !!conversationId} onOpenChange={setSheetOpen}>
          <SheetContent title="Contact profile" width="max-w-sm">{profile}</SheetContent>
        </Sheet>
      )}
    </div>
  )
}
