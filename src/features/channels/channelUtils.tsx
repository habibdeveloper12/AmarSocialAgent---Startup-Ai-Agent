import { Inbox, Megaphone, MessageSquareText, PenSquare, Reply, Send, type LucideIcon } from 'lucide-react'
import { CAPABILITY_LABELS, CHANNELS, channelSupports, unsupportedReason, type Capability, type ChannelType } from '@shared/channels.ts'
import type { AiAgent, Channel, ChannelHealth } from '@shared/types.ts'
import { Tooltip } from '@/components/ui/overlays'
import { cn, fmt } from '@/lib/utils'

export const CAPABILITY_ICONS: Record<Capability, LucideIcon> = {
  can_post: PenSquare,
  can_read_comments: MessageSquareText,
  can_reply_comments: Reply,
  can_read_dms: Inbox,
  can_send_dms: Send,
  can_manage_ads: Megaphone,
}
export const CAPABILITIES = Object.keys(CAPABILITY_ICONS) as Capability[]

const EXPIRY_WARNING_DAYS = 7

/** Stored status, upgraded to "expiring" when the token runs out within a week. */
export function effectiveHealth(ch: Channel, now = Date.now()): ChannelHealth {
  if (ch.status === 'connected' && ch.token_expires_at && new Date(ch.token_expires_at).getTime() - now < EXPIRY_WARNING_DAYS * 864e5) return 'expiring'
  return ch.status
}

export function healthExplanation(ch: Channel): string {
  switch (effectiveHealth(ch)) {
    case 'connected':
      return ch.token_expires_at ? `Access valid until ${fmt.date(ch.token_expires_at)}` : 'Connection healthy'
    case 'expiring':
      return `Access token expires ${fmt.relative(ch.token_expires_at)} (${fmt.date(ch.token_expires_at)}). Reconnect to avoid interruptions.`
    case 'error':
      return ch.error_message ?? 'The platform rejected our last request. Reconnect to restore access.'
    case 'disconnected':
      return 'Not syncing. Messages, comments and posts for this account are paused.'
  }
}

export function assignedAgent(ch: Channel, agents: AiAgent[] | undefined): AiAgent | undefined {
  if (!agents) return undefined
  if (ch.settings?.ai_agent_id) return agents.find((a) => a.id === ch.settings.ai_agent_id)
  return agents.find((a) => a.channel_ids.includes(ch.id))
}

/** Permissions a platform would ask for, derived from what the channel can do. */
export function requestedPermissions(type: ChannelType): string[] {
  const def = CHANNELS[type]
  const out = [`View your ${def.accountNoun.toLowerCase()} name, profile picture and follower count`]
  if (def.capabilities.can_read_dms) out.push('Read messages sent to your account')
  if (def.capabilities.can_send_dms) out.push('Send replies on your behalf')
  if (def.capabilities.can_post) out.push('Publish and schedule posts')
  if (def.capabilities.can_read_comments) out.push(def.capabilities.can_reply_comments ? 'Read, reply to and moderate comments' : 'Read comments on your posts')
  if (def.capabilities.can_manage_ads) out.push('Read ad performance and receive lead form submissions')
  return out
}

export function CapabilityMap({ type, className }: { type: ChannelType; className?: string }) {
  return (
    <ul className={cn('flex flex-wrap gap-1.5', className)} aria-label="Capabilities">
      {CAPABILITIES.map((cap) => {
        const Icon = CAPABILITY_ICONS[cap]
        const ok = channelSupports(type, cap)
        return (
          <li key={cap}>
            <Tooltip content={ok ? `${CAPABILITY_LABELS[cap]}: supported` : `${CAPABILITY_LABELS[cap]}: ${unsupportedReason(type, cap)}`}>
              <span
                tabIndex={0}
                aria-label={`${CAPABILITY_LABELS[cap]} ${ok ? 'supported' : 'not supported'}`}
                className={cn(
                  'relative flex size-7 items-center justify-center rounded-lg outline-none transition focus-visible:outline-2 focus-visible:outline-ring',
                  ok ? 'bg-success-soft text-[#1f6e4a] dark:text-[#7fd8ad]' : 'bg-muted text-muted-foreground/70',
                )}
              >
                <Icon className="size-3.5" />
                {!ok && <span aria-hidden className="absolute h-px w-5 rotate-[-40deg] bg-current" />}
              </span>
            </Tooltip>
          </li>
        )
      })}
    </ul>
  )
}
