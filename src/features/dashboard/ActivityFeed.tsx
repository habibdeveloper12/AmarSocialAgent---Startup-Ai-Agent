import { motion } from 'framer-motion'
import {
  AlertTriangle, AtSign, Bell, Bot, CheckCircle2, Hand, KeyRound, Link2, LogIn, Megaphone, MessageCircle, Phone, Settings2, ShieldCheck, UserPlus, Users, type LucideIcon,
} from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import type { AuditLog, Contact, Conversation, Notification } from '@shared/types.ts'
import { ChannelBadge } from '@/components/channel'
import { EmptyState, ListSkeleton } from '@/components/common'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/primitives'
import { cn, fmt } from '@/lib/utils'

interface FeedItem {
  id: string
  at: string
  icon: LucideIcon
  tone: 'primary' | 'accent' | 'danger' | 'success' | 'muted'
  title: string
  body: string
  link: string | null
  conversation?: Conversation
}

const NOTIFICATION_ICON: Record<Notification['type'], [LucideIcon, FeedItem['tone']]> = {
  message: [MessageCircle, 'accent'],
  handoff: [Hand, 'primary'],
  post_failed: [AlertTriangle, 'danger'],
  ad_alert: [Megaphone, 'danger'],
  call: [Phone, 'success'],
  lead: [UserPlus, 'success'],
  mention: [AtSign, 'primary'],
  system: [Bell, 'muted'],
}

function auditIcon(action: string): LucideIcon {
  if (action.startsWith('channel')) return Link2
  if (action.startsWith('member') || action.startsWith('role')) return Users
  if (action.startsWith('api_key')) return KeyRound
  if (action.startsWith('ai_agent')) return Bot
  if (action.startsWith('user.login')) return LogIn
  if (action.startsWith('post')) return CheckCircle2
  if (action.startsWith('settings')) return Settings2
  return ShieldCheck
}

const humanise = (action: string) => {
  const s = action.replace(/[._]/g, ' ')
  return s[0].toUpperCase() + s.slice(1)
}

const TONE: Record<FeedItem['tone'], string> = {
  primary: 'bg-primary-soft text-foreground',
  accent: 'bg-accent-soft text-foreground',
  danger: 'bg-danger-soft text-[#a3271e] dark:text-[#ff9b92]',
  success: 'bg-success-soft text-[#1f6e4a] dark:text-[#7fd8ad]',
  muted: 'bg-muted text-muted-foreground',
}

export function ActivityFeed({ notifications, audit, conversations, contacts, loading }: {
  notifications: Notification[] | undefined
  audit: AuditLog[] | undefined
  conversations: Conversation[] | undefined
  contacts: Map<string, Contact>
  loading: boolean
}) {
  const items = useMemo(() => {
    const out: FeedItem[] = []
    for (const n of notifications ?? []) {
      const [icon, tone] = NOTIFICATION_ICON[n.type] ?? [Bell, 'muted']
      out.push({ id: `n-${n.id}`, at: n.created_at, icon, tone, title: n.title, body: n.body, link: n.link })
    }
    for (const a of audit ?? []) {
      out.push({ id: `a-${a.id}`, at: a.created_at, icon: auditIcon(a.action), tone: 'muted', title: humanise(a.action), body: `${a.actor_name} · ${a.target}`, link: null })
    }
    for (const c of (conversations ?? []).slice(0, 6)) {
      const name = contacts.get(c.contact_id)?.name ?? 'A contact'
      out.push({ id: `c-${c.id}`, at: c.last_message_at, icon: MessageCircle, tone: 'accent', title: `Message from ${name}`, body: c.last_message_preview, link: `/inbox/${c.id}`, conversation: c })
    }
    return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 14)
  }, [notifications, audit, conversations, contacts])

  return (
    <Card className="flex min-h-0 flex-col">
      <CardHeader>
        <div>
          <CardTitle>Recent activity</CardTitle>
          <CardDescription>Messages, alerts and changes across the workspace</CardDescription>
        </div>
      </CardHeader>
      <div className="max-h-[460px] min-h-0 flex-1 overflow-y-auto px-3 pb-3 lg:max-h-none">
        {loading ? (
          <ListSkeleton rows={6} className="px-2" />
        ) : items.length === 0 ? (
          <EmptyState compact icon={Bell} title="No activity yet" description="New messages, alerts and team changes will show up here." action={<Link to="/channels" className="text-sm font-medium text-[#2b6cb0] hover:underline dark:text-accent">Connect a channel</Link>} />
        ) : (
          <ol className="relative">
            {items.map((it, i) => {
              const Icon = it.icon
              const inner = (
                <>
                  <span className="relative shrink-0">
                    <span className={cn('flex size-8 items-center justify-center rounded-lg', TONE[it.tone])}>
                      <Icon className="size-4" />
                    </span>
                    {it.conversation && <span className="absolute -bottom-1 -right-1"><ChannelBadge type={it.conversation.channel_type} size={14} /></span>}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-medium">{it.title}</span>
                      <time className="shrink-0 text-[11px] text-muted-foreground" dateTime={it.at} title={fmt.dateTime(it.at)}>{fmt.relative(it.at)}</time>
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{it.body}</span>
                  </span>
                </>
              )
              return (
                <motion.li key={it.id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 10) * 0.025 }}>
                  {it.link ? (
                    <Link to={it.link} className="flex gap-3 rounded-lg px-2 py-2.5 transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">{inner}</Link>
                  ) : (
                    <div className="flex gap-3 px-2 py-2.5">{inner}</div>
                  )}
                </motion.li>
              )
            })}
          </ol>
        )}
      </div>
    </Card>
  )
}
