// Channel icon, chip, and capability gate. Brand glyphs are simplified marks (no third-party logo assets).

import { Camera, Mail, MessageCircle, MessagesSquare, Music2, Pin, Play, Send, Smartphone, Store } from 'lucide-react'
import type * as React from 'react'
import { CHANNELS, channelSupports, unsupportedReason, type Capability, type ChannelType } from '@shared/channels.ts'
import { cn } from '@/lib/utils'
import { Tooltip } from './ui/overlays'

function Glyph({ type, className }: { type: ChannelType; className?: string }) {
  const text = (t: string, size = '0.62em') => <span className={cn('font-extrabold leading-none tracking-tight', className)} style={{ fontSize: size }}>{t}</span>
  switch (type) {
    case 'facebook': return text('f', '0.78em')
    case 'instagram': return <Camera className={className} />
    case 'whatsapp': return <MessageCircle className={className} />
    case 'telegram': return <Send className={className} />
    case 'linkedin': return text('in')
    case 'x': return text('𝕏', '0.7em')
    case 'tiktok': return <Music2 className={className} />
    case 'youtube': return <Play className={className} fill="currentColor" />
    case 'google_business': return <Store className={className} />
    case 'pinterest': return <Pin className={className} />
    case 'live_chat': return <MessagesSquare className={className} />
    case 'sms': return <Smartphone className={className} />
    case 'email': return <Mail className={className} />
    case 'wordpress': return text('W', '0.7em')
  }
}

export function ChannelIcon({ type, size = 28, className, rounded = 'lg' }: { type: ChannelType; size?: number; className?: string; rounded?: 'lg' | 'full' }) {
  const def = CHANNELS[type]
  const bg = type === 'instagram' ? 'linear-gradient(135deg,#FEDA75 0%,#FA7E1E 30%,#D62976 60%,#962FBF 85%,#4F5BD5 100%)' : def.colour
  return (
    <span
      aria-label={def.shortLabel}
      role="img"
      className={cn('inline-flex shrink-0 items-center justify-center', rounded === 'full' ? 'rounded-full' : 'rounded-[28%]', className)}
      style={{ width: size, height: size, background: bg, color: def.onColour, fontSize: size }}
    >
      <Glyph type={type} className="size-[55%]" />
    </span>
  )
}

/** Small overlay badge (e.g. on an avatar) showing the channel. */
export function ChannelBadge({ type, size = 16 }: { type: ChannelType; size?: number }) {
  return <ChannelIcon type={type} size={size} rounded="full" className="ring-2 ring-surface" />
}

export function ChannelChip({ type, label, className }: { type: ChannelType; label?: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border border-border bg-surface py-0.5 pl-0.5 pr-2 text-xs font-medium', className)}>
      <ChannelIcon type={type} size={18} rounded="full" />
      {label ?? CHANNELS[type].shortLabel}
    </span>
  )
}

/**
 * Disables its child when the channel lacks a capability and explains why in a tooltip.
 * Child must accept `disabled` (buttons, inputs).
 */
export function CapabilityGate({ channel, capability, children }: { channel: ChannelType; capability: Capability; children: React.ReactElement<{ disabled?: boolean }> }) {
  if (channelSupports(channel, capability)) return children
  return (
    <Tooltip content={unsupportedReason(channel, capability)}>
      <span tabIndex={0} className="inline-flex cursor-not-allowed rounded-[10px] focus-visible:outline-2 focus-visible:outline-ring">
        <span className="pointer-events-none inline-flex opacity-60" aria-disabled>
          {children}
        </span>
      </span>
    </Tooltip>
  )
}
