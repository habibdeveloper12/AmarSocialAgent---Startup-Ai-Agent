import { motion } from 'framer-motion'
import { AlertOctagon, CheckCircle2, ChevronRight, Hand, Megaphone, MessageCircle, PlugZap, Send, type LucideIcon } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import type { Ad, AdAlert, AdCampaign, Channel, Contact, Conversation, Post } from '@shared/types.ts'
import { CHANNELS } from '@shared/channels.ts'
import { ChannelBadge } from '@/components/channel'
import { EmptyState, ListSkeleton } from '@/components/common'
import { Badge, Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/primitives'
import { cn, fmt } from '@/lib/utils'

type Severity = 'critical' | 'warning' | 'info'

interface AttentionItem {
  id: string
  icon: LucideIcon
  severity: Severity
  title: string
  body: string
  at: string | null
  to: string
  label: string
  conversation?: Conversation
}

const SEVERITY_BADGE: Record<Severity, { variant: 'danger' | 'warning' | 'info'; label: string }> = {
  critical: { variant: 'danger', label: 'Urgent' },
  warning: { variant: 'warning', label: 'Review' },
  info: { variant: 'info', label: 'Reply' },
}
const ALERT_LABEL: Record<AdAlert['type'], string> = { spend_spike: 'Ad spend spike', cpl_above_target: 'Cost per lead above target', ad_rejected: 'Ad rejected by platform', budget_depleted: 'Campaign budget depleted' }
const RANK: Record<Severity, number> = { critical: 0, warning: 1, info: 2 }

export function NeedsAttention({ conversations, contacts, posts, campaigns, ads, alerts, channels, loading }: {
  conversations: Conversation[] | undefined
  contacts: Map<string, Contact>
  posts: Post[] | undefined
  campaigns: AdCampaign[] | undefined
  ads: Ad[] | undefined
  alerts: AdAlert[] | undefined
  channels: Channel[] | undefined
  loading: boolean
}) {
  const items = useMemo(() => {
    const out: AttentionItem[] = []
    const chats = (conversations ?? []).filter((c) => c.status === 'open' && (c.needs_human || c.unread_count > 0))
    chats
      .sort((a, b) => Number(b.needs_human) - Number(a.needs_human) || b.last_message_at.localeCompare(a.last_message_at))
      .slice(0, 5)
      .forEach((c) => {
        const name = contacts.get(c.contact_id)?.name ?? 'Contact'
        out.push({
          id: `c-${c.id}`, icon: c.needs_human ? Hand : MessageCircle, severity: c.needs_human ? 'critical' : 'info',
          title: c.needs_human ? `${name} needs a human` : `${name} is waiting for a reply`,
          body: c.last_message_preview, at: c.last_message_at, to: `/inbox/${c.id}`, label: c.needs_human ? 'Handoff' : `${c.unread_count} unread`, conversation: c,
        })
      })
    if (chats.length > 5) out.push({ id: 'c-more', icon: MessageCircle, severity: 'info', title: `${chats.length - 5} more unanswered conversations`, body: 'Open the inbox to work through the queue', at: null, to: '/inbox?filter=unanswered', label: 'Inbox' })

    const failed = (posts ?? []).filter((p) => p.status === 'failed')
    if (failed.length) {
      out.push({
        id: 'posts-failed', icon: Send, severity: 'critical',
        title: failed.length === 1 ? 'A post failed to publish' : `${failed.length} posts failed to publish`,
        body: failed[0].error ?? failed[0].body.slice(0, 90), at: failed[0].scheduled_at, to: '/publisher?status=failed', label: 'Publisher',
      })
    }

    for (const ch of channels ?? []) {
      if (ch.status === 'error' || ch.status === 'expiring') {
        out.push({
          id: `ch-${ch.id}`, icon: PlugZap, severity: ch.status === 'error' ? 'critical' : 'warning',
          title: ch.status === 'error' ? `${CHANNELS[ch.type].shortLabel} disconnected with an error` : `${CHANNELS[ch.type].shortLabel} token expires ${fmt.relative(ch.token_expires_at)}`,
          body: ch.error_message ?? `${ch.name} — reconnect to keep syncing`, at: null, to: '/channels?filter=attention', label: 'Channels',
        })
      }
    }

    for (const a of alerts ?? []) {
      out.push({ id: `al-${a.id}`, icon: AlertOctagon, severity: a.severity === 'critical' ? 'critical' : a.severity === 'warning' ? 'warning' : 'info', title: ALERT_LABEL[a.type] ?? a.type, body: a.message, at: a.created_at, to: '/ads', label: 'Ads' })
    }
    const stopped = (campaigns ?? []).filter((c) => c.status === 'rejected' || c.status === 'paused')
    for (const c of stopped.slice(0, 3)) {
      out.push({ id: `camp-${c.id}`, icon: Megaphone, severity: c.status === 'rejected' ? 'critical' : 'warning', title: `Campaign ${c.status}: ${c.name}`, body: `${fmt.currency(c.daily_budget)}/day budget · ${c.objective}`, at: null, to: '/ads', label: 'Ads' })
    }
    for (const ad of (ads ?? []).slice(0, 3)) {
      out.push({ id: `ad-${ad.id}`, icon: Megaphone, severity: 'critical', title: `Ad rejected: ${ad.name}`, body: ad.rejection_reason ?? 'Review the creative and resubmit', at: null, to: '/ads', label: 'Ads' })
    }
    return out.sort((a, b) => RANK[a.severity] - RANK[b.severity])
  }, [conversations, contacts, posts, campaigns, ads, alerts, channels])

  const urgent = items.filter((i) => i.severity === 'critical').length

  return (
    <Card className="flex min-h-0 flex-col">
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            Needs attention
            {!loading && items.length > 0 && <Badge variant={urgent ? 'danger' : 'warning'}>{items.length}</Badge>}
          </CardTitle>
          <CardDescription>Chats, posts, channels and ads that need action</CardDescription>
        </div>
      </CardHeader>
      <div className="max-h-[460px] min-h-0 flex-1 overflow-y-auto px-3 pb-3 lg:max-h-none">
        {loading ? (
          <ListSkeleton rows={5} className="px-2" />
        ) : items.length === 0 ? (
          <EmptyState compact icon={CheckCircle2} title="All clear" description="Nothing is waiting on you right now. Nice work." action={<Link to="/inbox" className="text-sm font-medium text-[#2b6cb0] hover:underline dark:text-accent">Open inbox</Link>} />
        ) : (
          <ul className="space-y-1">
            {items.map((it, i) => {
              const Icon = it.icon
              const sev = SEVERITY_BADGE[it.severity]
              return (
                <motion.li key={it.id} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.03 }}>
                  <Link to={it.to} className="group flex items-center gap-3 rounded-lg px-2 py-2.5 transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
                    <span className="relative shrink-0">
                      <span className={cn('flex size-8 items-center justify-center rounded-lg', it.severity === 'critical' ? 'bg-danger-soft text-[#a3271e] dark:text-[#ff9b92]' : it.severity === 'warning' ? 'bg-warning-soft text-[#7a5500] dark:text-[#f5cf6e]' : 'bg-accent-soft text-foreground')}>
                        <Icon className="size-4" />
                      </span>
                      {it.conversation && <span className="absolute -bottom-1 -right-1"><ChannelBadge type={it.conversation.channel_type} size={14} /></span>}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{it.title}</span>
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {it.at && <>{fmt.relative(it.at)} · </>}{it.body}
                      </span>
                    </span>
                    <Badge variant={sev.variant} className="hidden shrink-0 sm:inline-flex">{it.label}</Badge>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5" />
                  </Link>
                </motion.li>
              )
            })}
          </ul>
        )}
      </div>
    </Card>
  )
}
