// Centre panel: header, handoff / bot / messaging-window banners, message history and composer.

import { AnimatePresence, motion } from 'framer-motion'
import { AlarmClock, ArrowDown, Bot, Hand, Loader2, MessagesSquare, ShieldAlert } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CHANNELS, messagingWindowState } from '@shared/channels.ts'
import { f } from '@shared/db.ts'
import type { Message } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { EmptyState, ErrorState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/primitives'
import { useInfiniteList, useList, useRow } from '@/data/hooks'
import { cn, fmt } from '@/lib/utils'
import { Composer } from './Composer'
import { dayLabel, firstName, isSameDay, useNow } from './lib'
import { MessageBubble, TypingIndicator, type SenderInfo } from './MessageBubble'
import { ThreadHeader } from './ThreadHeader'
import { useConversationActions } from './useConversationActions'

interface ThreadProps {
  conversationId: string
  onBack?: () => void
  onToggleProfile: () => void
  profileOpen: boolean
  /** ISO time: messages newer than this are replayed with typing indicators (used after “Simulate inbound”). */
  replayFrom?: string | null
}

export function Thread({ conversationId, onBack, onToggleProfile, profileOpen, replayFrom }: ThreadProps) {
  const { backend, members, can } = useWorkspace()
  const convQ = useRow('conversations', conversationId)
  const conv = convQ.data
  const contactQ = useRow('contacts', conv?.contact_id)
  const contact = contactQ.data
  const agentQ = useRow('ai_agents', conv?.ai_agent_id)
  const lastInboundQ = useList('messages', { filters: [f.eq('conversation_id', conversationId), f.eq('direction', 'inbound'), f.eq('sender_type', 'contact')], order: [{ column: 'created_at', ascending: false }], limit: 5 })
  const handoffQ = useList('handoff_events', { filters: [f.eq('conversation_id', conversationId)], order: [{ column: 'created_at', ascending: false }], limit: 1 })
  const actions = useConversationActions(conv)
  const now = useNow(60000)

  // Mark as read when opened (and whenever new inbound messages arrive while it is open).
  const unread = conv?.unread_count ?? 0
  useEffect(() => {
    if (!conv || unread === 0 || !can('inbox.reply')) return
    backend.db.update('conversations', conv.id, { unread_count: 0 }).catch(() => undefined)
  }, [conv?.id, unread]) // eslint-disable-line react-hooks/exhaustive-deps

  const sender: SenderInfo = useMemo(
    () => ({
      contactName: contact?.name ?? 'Contact',
      aiName: agentQ.data?.name ?? 'AI assistant',
      humanName: (id) => members.find((m) => m.user_id === id)?.profile?.full_name ?? 'Team member',
    }),
    [contact?.name, agentQ.data?.name, members],
  )

  if (convQ.isError) return <div className="p-6"><ErrorState error={convQ.error} onRetry={() => convQ.refetch()} /></div>
  if (convQ.isLoading) return <ThreadSkeleton />
  if (!conv) {
    return (
      <div className="flex h-full items-center justify-center">
        <EmptyState icon={MessagesSquare} title="Conversation not found" description="It may have been merged or you no longer have access." action={onBack && <Button variant="outline" onClick={onBack}>Back to inbox</Button>} />
      </div>
    )
  }

  const win = messagingWindowState(conv.channel_type, conv.last_inbound_at, now)
  const handoff = handoffQ.data?.[0]
  const def = CHANNELS[conv.channel_type]
  const open = conv.status !== 'closed'

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <ThreadHeader conv={conv} contact={contact} actions={actions} onBack={onBack} onToggleProfile={onToggleProfile} profileOpen={profileOpen} />

      <AnimatePresence initial={false}>
        {open && conv.needs_human && (
          <Banner key="nh" tone="danger" icon={<Hand className="size-4" />}>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Needs a human</p>
              <p className="text-xs opacity-90">{handoff && !handoff.resolved_at ? `${handoff.reason} · ${fmt.relative(handoff.created_at)}` : 'The AI handed this conversation over to your team.'}</p>
            </div>
            <Button size="sm" onClick={actions.takeOver} loading={actions.takingOver} disabled={!can('inbox.reply')}>{!actions.takingOver && <Hand />} Take over</Button>
          </Banner>
        )}
        {open && !conv.needs_human && conv.handled_by === 'bot' && (
          <Banner key="bot" tone="accent" icon={<Bot className="size-4" />}>
            <p className="min-w-0 flex-1"><strong>{agentQ.data?.name ?? 'Your AI agent'}</strong> is handling this conversation.</p>
            <Button size="sm" variant="outline" onClick={actions.takeOver} loading={actions.takingOver} disabled={!can('inbox.reply')}>{!actions.takingOver && <Hand />} Take over</Button>
          </Banner>
        )}
        {conv.status === 'snoozed' && (
          <Banner key="snz" tone="warning" icon={<AlarmClock className="size-4" />}>
            <p className="min-w-0 flex-1">Snoozed until <strong>{fmt.dateTime(conv.snoozed_until)}</strong>. It will reopen automatically, or when the contact replies.</p>
            <Button size="sm" variant="outline" onClick={actions.reopen} disabled={!can('inbox.assign')}>Unsnooze</Button>
          </Banner>
        )}
        {open && !win.open && (
          <Banner key="win" tone="warning" icon={<ShieldAlert className="size-4" />}>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{def.messagingWindowHours}-hour messaging window closed</p>
              <p className="text-xs opacity-90">{def.windowPolicy}</p>
            </div>
          </Banner>
        )}
      </AnimatePresence>

      <MessageList key={conversationId} conversationId={conversationId} sender={sender} contactFirst={firstName(contact?.name)} replayFrom={replayFrom ?? null} />

      <Composer
        conv={conv}
        contact={contact}
        lastInboundText={lastInboundQ.data?.find((m) => m.body)?.body || conv.subject || conv.last_message_preview || null}
        onSent={() => window.dispatchEvent(new CustomEvent('asc-inbox:scroll-bottom'))}
      />
    </div>
  )
}

function Banner({ tone, icon, children }: { tone: 'danger' | 'accent' | 'warning'; icon: ReactNode; children: ReactNode }) {
  const tones = {
    danger: 'bg-danger-soft text-[#a3271e] dark:text-[#ff9b92] border-danger/25',
    accent: 'bg-accent-soft text-[#245e93] dark:text-accent border-accent/30',
    warning: 'bg-warning-soft text-[#7a5500] dark:text-[#f5cf6e] border-warning/30',
  }
  return (
    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
      <div className={cn('flex items-center gap-3 border-b px-4 py-2.5 text-sm', tones[tone])} role={tone === 'danger' ? 'alert' : 'status'}>
        <span className="shrink-0">{icon}</span>
        {children}
      </div>
    </motion.div>
  )
}

const NEAR_BOTTOM = 160

function MessageList({ conversationId, sender, contactFirst, replayFrom }: { conversationId: string; sender: SenderInfo; contactFirst: string; replayFrom: string | null }) {
  const q = useInfiniteList('messages', { filters: [f.eq('conversation_id', conversationId)], order: [{ column: 'created_at', ascending: false }] }, 30)

  const messages = useMemo(() => {
    const seen = new Set<string>()
    const rows = (q.data?.pages ?? []).flatMap((p) => p.rows).filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
    return rows.sort((a, b) => a.created_at.localeCompare(b.created_at))
  }, [q.data])

  // ── Staged reveal: new messages appear after a short typing indicator ──
  const baseline = useRef<string | null>(null)
  if (baseline.current === null && q.data) {
    const newest = messages.at(-1)?.created_at ?? ''
    baseline.current = replayFrom && replayFrom < newest && Date.now() - new Date(replayFrom).getTime() < 120000 ? replayFrom : newest
  }
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set())
  const pending = useMemo(() => (baseline.current == null ? [] : messages.filter((m) => m.created_at > baseline.current! && !revealed.has(m.id))), [messages, revealed])
  const head = pending[0]
  const [typing, setTyping] = useState<'ai' | 'contact' | null>(null)

  useEffect(() => {
    if (!head) {
      setTyping(null)
      return
    }
    const who = head.sender_type === 'contact' ? 'contact' : head.sender_type === 'ai' ? 'ai' : null
    const reveal = () => setRevealed((s) => new Set(s).add(head.id))
    if (!who) {
      setTyping(null)
      reveal()
      return
    }
    setTyping(who)
    const t = setTimeout(reveal, who === 'ai' ? 1500 : 1100)
    return () => clearTimeout(t)
  }, [head?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const visible = useMemo(() => messages.filter((m) => baseline.current == null || m.created_at <= baseline.current || revealed.has(m.id)), [messages, revealed])

  // ── Scrolling ──
  const scroller = useRef<HTMLDivElement>(null)
  const topSentinel = useRef<HTMLDivElement>(null)
  const ready = useRef(false)
  const restore = useRef<{ height: number; top: number } | null>(null)
  const [showJump, setShowJump] = useState(false)

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scroller.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
  }, [])

  useEffect(() => {
    const on = () => requestAnimationFrame(() => scrollToBottom(true))
    window.addEventListener('asc-inbox:scroll-bottom', on)
    return () => window.removeEventListener('asc-inbox:scroll-bottom', on)
  }, [scrollToBottom])

  // Initial position: bottom.
  useLayoutEffect(() => {
    if (!ready.current && q.data && scroller.current) {
      scrollToBottom()
      requestAnimationFrame(() => {
        scrollToBottom()
        ready.current = true
      })
    }
  }, [q.data, scrollToBottom])

  // Preserve scroll position after older messages are prepended.
  const oldestId = visible[0]?.id
  useLayoutEffect(() => {
    const el = scroller.current
    if (el && restore.current) {
      el.scrollTop = el.scrollHeight - restore.current.height + restore.current.top
      restore.current = null
    }
  }, [oldestId])

  // Follow new messages when the reader is near the bottom.
  const newestId = visible.at(-1)?.id
  const nearBottom = useRef(true)
  useLayoutEffect(() => {
    if (ready.current && nearBottom.current) scrollToBottom(true)
  }, [newestId, typing, scrollToBottom])

  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight
    nearBottom.current = dist < NEAR_BOTTOM
    setShowJump(dist > 600)
  }

  const fetchOlder = useCallback(() => {
    const el = scroller.current
    if (!el || !ready.current || !q.hasNextPage || q.isFetchingNextPage) return
    restore.current = { height: el.scrollHeight, top: el.scrollTop }
    q.fetchNextPage()
  }, [q])

  useEffect(() => {
    const el = topSentinel.current
    if (!el) return
    const io = new IntersectionObserver((e) => e[0].isIntersecting && fetchOlder(), { root: scroller.current, rootMargin: '120px 0px 0px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [fetchOlder])

  if (q.isError) return <div className="flex-1 p-6"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>

  return (
    <div className="relative min-h-0 flex-1">
      <div ref={scroller} onScroll={onScroll} className="h-full overflow-y-auto px-3 py-4 sm:px-6" aria-live="polite" aria-label="Message history">
        <div ref={topSentinel} className="h-px" />
        {q.isFetchingNextPage && (
          <div className="flex items-center justify-center gap-2 py-2 text-xs text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> Loading earlier messages</div>
        )}
        {!q.hasNextPage && !q.isLoading && visible.length > 0 && (
          <p className="py-2 text-center text-xs text-muted-foreground">Start of conversation · {fmt.dateTime(visible[0].created_at)}</p>
        )}
        {q.isLoading ? (
          <MessagesSkeleton />
        ) : visible.length === 0 && !typing ? (
          <EmptyState compact icon={MessagesSquare} title="No messages yet" description="Send the first message below to start the conversation." />
        ) : (
          <div className="mx-auto max-w-3xl space-y-3">
            {visible.map((m, i) => (
              <DayAware key={m.id} m={m} prev={visible[i - 1]}>
                <MessageBubble m={m} sender={sender} animate={baseline.current != null && m.created_at > baseline.current} />
              </DayAware>
            ))}
            <AnimatePresence>
              {typing && <TypingIndicator key={typing} who={typing} name={typing === 'contact' ? contactFirst : sender.aiName} />}
            </AnimatePresence>
          </div>
        )}
      </div>
      <AnimatePresence>
        {showJump && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} className="absolute bottom-4 left-1/2 -translate-x-1/2">
            <Button size="sm" variant="outline" className="shadow-lift" onClick={() => scrollToBottom(true)}><ArrowDown /> Latest messages</Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function DayAware({ m, prev, children }: { m: Message; prev: Message | undefined; children: ReactNode }) {
  return (
    <>
      {(!prev || !isSameDay(prev.created_at, m.created_at)) && (
        <div className="flex items-center gap-3 py-2" role="separator">
          <span className="h-px flex-1 bg-border/70" />
          <span className="rounded-full bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground ring-1 ring-border/70">{dayLabel(m.created_at)}</span>
          <span className="h-px flex-1 bg-border/70" />
        </div>
      )}
      {children}
    </>
  )
}

function MessagesSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {[60, 40, 72, 35, 55].map((w, i) => (
        <div key={i} className={cn('flex items-end gap-2', i % 2 ? 'justify-end' : 'justify-start')}>
          {i % 2 === 0 && <Skeleton className="size-7 shrink-0 rounded-full" />}
          <div style={{ width: `${w}%` }}><Skeleton className="h-14 w-full rounded-2xl" /></div>
        </div>
      ))}
    </div>
  )
}

export function ThreadSkeleton() {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-border/70 bg-surface px-4 py-3">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex-1 space-y-2"><Skeleton className="h-4 w-40" /><Skeleton className="h-3 w-56" /></div>
        <Skeleton className="h-8 w-24" />
      </div>
      <div className="flex-1 p-6"><MessagesSkeleton /></div>
      <div className="border-t border-border/70 p-3"><Skeleton className="h-24 w-full rounded-xl" /></div>
    </div>
  )
}

export function NoConversationSelected() {
  return (
    <div className="flex h-full items-center justify-center bg-background">
      <EmptyState
        icon={MessagesSquare}
        title="Pick a conversation"
        description="Choose a conversation from the list to read the thread, reply, or take over from your AI agent."
      />
    </div>
  )
}

