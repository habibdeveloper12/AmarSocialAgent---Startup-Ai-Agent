// Channel registry shared by the web app and Edge Functions.
// Pure TypeScript only (no npm/Deno imports) so both runtimes can load it.

export type ChannelType =
  | 'facebook'
  | 'instagram'
  | 'whatsapp'
  | 'telegram'
  | 'linkedin'
  | 'x'
  | 'tiktok'
  | 'youtube'
  | 'google_business'
  | 'pinterest'
  | 'live_chat'
  | 'sms'
  | 'email'
  | 'wordpress'

export type Capability =
  | 'can_post'
  | 'can_read_comments'
  | 'can_reply_comments'
  | 'can_read_dms'
  | 'can_send_dms'
  | 'can_manage_ads'

export type PostType = 'feed' | 'reel' | 'story' | 'carousel' | 'thread' | 'video'

export interface ChannelDefinition {
  type: ChannelType
  label: string
  shortLabel: string
  colour: string
  /** Text colour to use on top of the brand colour chip */
  onColour: string
  capabilities: Record<Capability, boolean>
  /** Why a capability is unavailable, shown in tooltips */
  unsupportedReasons: Partial<Record<Capability, string>>
  charLimit: number | null
  postTypes: PostType[]
  /** Messaging window in hours after the last inbound message; null = no window */
  messagingWindowHours: number | null
  windowPolicy?: string
  accountNoun: string
  adsPlatform?: AdPlatform
}

export type AdPlatform = 'meta' | 'google' | 'tiktok' | 'linkedin'

const all = (overrides: Partial<Record<Capability, boolean>>): Record<Capability, boolean> => ({
  can_post: true,
  can_read_comments: true,
  can_reply_comments: true,
  can_read_dms: true,
  can_send_dms: true,
  can_manage_ads: false,
  ...overrides,
})

export const CHANNELS: Record<ChannelType, ChannelDefinition> = {
  facebook: {
    type: 'facebook',
    label: 'Facebook Pages',
    shortLabel: 'Facebook',
    colour: '#1877F2',
    onColour: '#FFFFFF',
    capabilities: all({ can_manage_ads: true }),
    unsupportedReasons: {},
    charLimit: 63206,
    postTypes: ['feed', 'reel', 'story', 'carousel', 'video'],
    messagingWindowHours: 24,
    windowPolicy: 'Meta only allows free-form replies within 24 hours of the customer’s last message. After that, send an approved message tag or template.',
    accountNoun: 'Page',
    adsPlatform: 'meta',
  },
  instagram: {
    type: 'instagram',
    label: 'Instagram Business',
    shortLabel: 'Instagram',
    colour: '#E1306C',
    onColour: '#FFFFFF',
    capabilities: all({ can_manage_ads: true }),
    unsupportedReasons: {},
    charLimit: 2200,
    postTypes: ['feed', 'reel', 'story', 'carousel'],
    messagingWindowHours: 24,
    windowPolicy: 'Instagram DMs follow Meta’s 24-hour messaging window. Use the Human Agent tag or a template after it closes.',
    accountNoun: 'Business account',
    adsPlatform: 'meta',
  },
  whatsapp: {
    type: 'whatsapp',
    label: 'WhatsApp Business',
    shortLabel: 'WhatsApp',
    colour: '#25D366',
    onColour: '#393939',
    capabilities: all({ can_post: false, can_read_comments: false, can_reply_comments: false }),
    unsupportedReasons: {
      can_post: 'WhatsApp Business has no public feed to publish posts to.',
      can_read_comments: 'WhatsApp has no public comments.',
      can_reply_comments: 'WhatsApp has no public comments.',
      can_manage_ads: 'WhatsApp click-to-chat ads are managed through Meta Ads.',
    },
    charLimit: 4096,
    postTypes: [],
    messagingWindowHours: 24,
    windowPolicy: 'WhatsApp requires an approved template message once 24 hours have passed since the customer last messaged you.',
    accountNoun: 'Phone number',
  },
  telegram: {
    type: 'telegram',
    label: 'Telegram',
    shortLabel: 'Telegram',
    colour: '#26A5E4',
    onColour: '#393939',
    capabilities: all({ can_read_comments: false, can_reply_comments: false }),
    unsupportedReasons: {
      can_read_comments: 'Telegram channel comments are not available through the Bot API.',
      can_reply_comments: 'Telegram channel comments are not available through the Bot API.',
      can_manage_ads: 'Telegram Ads are not available through a public API.',
    },
    charLimit: 4096,
    postTypes: ['feed', 'video'],
    messagingWindowHours: null,
    accountNoun: 'Bot / channel',
  },
  linkedin: {
    type: 'linkedin',
    label: 'LinkedIn Pages',
    shortLabel: 'LinkedIn',
    colour: '#0A66C2',
    onColour: '#FFFFFF',
    capabilities: all({ can_read_dms: false, can_send_dms: false, can_manage_ads: true }),
    unsupportedReasons: {
      can_read_dms: 'LinkedIn does not expose Page messages to third-party apps.',
      can_send_dms: 'LinkedIn does not allow third-party apps to send Page messages.',
    },
    charLimit: 3000,
    postTypes: ['feed', 'carousel', 'video'],
    messagingWindowHours: null,
    accountNoun: 'Company page',
    adsPlatform: 'linkedin',
  },
  x: {
    type: 'x',
    label: 'X (Twitter)',
    shortLabel: 'X',
    colour: '#000000',
    onColour: '#FFFFFF',
    capabilities: all({}),
    unsupportedReasons: { can_manage_ads: 'X Ads is not yet supported.' },
    charLimit: 280,
    postTypes: ['feed', 'thread', 'video'],
    messagingWindowHours: null,
    accountNoun: 'Account',
  },
  tiktok: {
    type: 'tiktok',
    label: 'TikTok',
    shortLabel: 'TikTok',
    colour: '#111111',
    onColour: '#FFFFFF',
    capabilities: all({ can_read_dms: false, can_send_dms: false, can_manage_ads: true }),
    unsupportedReasons: {
      can_read_dms: 'TikTok does not provide DM access for business accounts.',
      can_send_dms: 'TikTok does not provide DM access for business accounts.',
    },
    charLimit: 2200,
    postTypes: ['reel', 'video'],
    messagingWindowHours: null,
    accountNoun: 'Business account',
    adsPlatform: 'tiktok',
  },
  youtube: {
    type: 'youtube',
    label: 'YouTube',
    shortLabel: 'YouTube',
    colour: '#FF0000',
    onColour: '#FFFFFF',
    capabilities: all({ can_read_dms: false, can_send_dms: false }),
    unsupportedReasons: {
      can_read_dms: 'YouTube has no direct messaging.',
      can_send_dms: 'YouTube has no direct messaging.',
      can_manage_ads: 'YouTube ads are managed through Google Ads.',
    },
    charLimit: 5000,
    postTypes: ['video', 'reel'],
    messagingWindowHours: null,
    accountNoun: 'Channel',
  },
  google_business: {
    type: 'google_business',
    label: 'Google Business Profile',
    shortLabel: 'Google Business',
    colour: '#4285F4',
    onColour: '#FFFFFF',
    capabilities: all({ can_read_dms: false, can_send_dms: false, can_manage_ads: true }),
    unsupportedReasons: {
      can_read_dms: 'Google Business Messages was retired by Google in 2024.',
      can_send_dms: 'Google Business Messages was retired by Google in 2024.',
    },
    charLimit: 1500,
    postTypes: ['feed'],
    messagingWindowHours: null,
    accountNoun: 'Location',
    adsPlatform: 'google',
  },
  pinterest: {
    type: 'pinterest',
    label: 'Pinterest',
    shortLabel: 'Pinterest',
    colour: '#E60023',
    onColour: '#FFFFFF',
    capabilities: all({ can_read_dms: false, can_send_dms: false, can_reply_comments: false }),
    unsupportedReasons: {
      can_read_dms: 'Pinterest does not expose messages through its API.',
      can_send_dms: 'Pinterest does not expose messages through its API.',
      can_reply_comments: 'Pinterest does not allow replying to comments through its API.',
      can_manage_ads: 'Pinterest Ads is not yet supported.',
    },
    charLimit: 500,
    postTypes: ['feed', 'video'],
    messagingWindowHours: null,
    accountNoun: 'Board',
  },
  live_chat: {
    type: 'live_chat',
    label: 'Website Live Chat',
    shortLabel: 'Live Chat',
    colour: '#F57722',
    onColour: '#393939',
    capabilities: all({ can_post: false, can_read_comments: false, can_reply_comments: false }),
    unsupportedReasons: {
      can_post: 'Live chat is a messaging widget, not a publishing channel.',
      can_read_comments: 'Live chat has no public comments.',
      can_reply_comments: 'Live chat has no public comments.',
      can_manage_ads: 'Live chat has no ads platform.',
    },
    charLimit: null,
    postTypes: [],
    messagingWindowHours: null,
    accountNoun: 'Website',
  },
  sms: {
    type: 'sms',
    label: 'SMS',
    shortLabel: 'SMS',
    colour: '#67ADED',
    onColour: '#393939',
    capabilities: all({ can_post: false, can_read_comments: false, can_reply_comments: false }),
    unsupportedReasons: {
      can_post: 'SMS is one-to-one messaging only.',
      can_read_comments: 'SMS has no public comments.',
      can_reply_comments: 'SMS has no public comments.',
      can_manage_ads: 'SMS has no ads platform.',
    },
    charLimit: 1600,
    postTypes: [],
    messagingWindowHours: null,
    accountNoun: 'Number',
  },
  email: {
    type: 'email',
    label: 'Email',
    shortLabel: 'Email',
    colour: '#8B7AD6',
    onColour: '#393939',
    capabilities: all({ can_post: false, can_read_comments: false, can_reply_comments: false }),
    unsupportedReasons: {
      can_post: 'Email is one-to-one messaging only. Use a newsletter tool for broadcasts.',
      can_read_comments: 'Email has no public comments.',
      can_reply_comments: 'Email has no public comments.',
      can_manage_ads: 'Email has no ads platform.',
    },
    charLimit: null,
    postTypes: [],
    messagingWindowHours: null,
    accountNoun: 'Inbox',
  },
  wordpress: {
    type: 'wordpress',
    label: 'WordPress website',
    shortLabel: 'WordPress',
    colour: '#21759B',
    onColour: '#FFFFFF',
    // Blog articles are written and published from Publisher → Blog, not the social composer.
    capabilities: all({ can_post: false, can_read_comments: false, can_reply_comments: false, can_read_dms: false, can_send_dms: false, can_manage_ads: false }),
    unsupportedReasons: {
      can_post: 'WordPress articles are created in Publisher → Blog.',
      can_read_comments: 'WordPress comments aren’t synced yet.',
      can_reply_comments: 'WordPress comments aren’t synced yet.',
      can_read_dms: 'WordPress has no direct messages.',
      can_send_dms: 'WordPress has no direct messages.',
      can_manage_ads: 'WordPress has no ads platform.',
    },
    charLimit: null,
    postTypes: [],
    messagingWindowHours: null,
    accountNoun: 'Website',
  },
}

export const CHANNEL_TYPES = Object.keys(CHANNELS) as ChannelType[]

export const CAPABILITY_LABELS: Record<Capability, string> = {
  can_post: 'Publish posts',
  can_read_comments: 'Read comments',
  can_reply_comments: 'Reply to comments',
  can_read_dms: 'Read messages',
  can_send_dms: 'Send messages',
  can_manage_ads: 'Manage ads',
}

export function channelSupports(type: ChannelType, cap: Capability): boolean {
  return CHANNELS[type].capabilities[cap]
}

export function unsupportedReason(type: ChannelType, cap: Capability): string {
  return (
    CHANNELS[type].unsupportedReasons[cap] ??
    `${CHANNELS[type].shortLabel} does not support “${CAPABILITY_LABELS[cap].toLowerCase()}”.`
  )
}

/** Returns whether a free-form reply is currently allowed given the last inbound message time. */
export function messagingWindowState(
  type: ChannelType,
  lastInboundAt: string | null | undefined,
  now: Date = new Date(),
): { open: boolean; hoursLeft: number | null; windowHours: number | null } {
  const windowHours = CHANNELS[type].messagingWindowHours
  if (windowHours == null) return { open: true, hoursLeft: null, windowHours }
  if (!lastInboundAt) return { open: false, hoursLeft: 0, windowHours }
  const elapsed = (now.getTime() - new Date(lastInboundAt).getTime()) / 36e5
  const hoursLeft = Math.max(0, windowHours - elapsed)
  return { open: hoursLeft > 0, hoursLeft, windowHours }
}

export const AD_PLATFORMS: Record<AdPlatform, { label: string; colour: string; onColour: string }> = {
  meta: { label: 'Meta Ads', colour: '#1877F2', onColour: '#FFFFFF' },
  google: { label: 'Google Ads', colour: '#4285F4', onColour: '#FFFFFF' },
  tiktok: { label: 'TikTok Ads', colour: '#111111', onColour: '#FFFFFF' },
  linkedin: { label: 'LinkedIn Ads', colour: '#0A66C2', onColour: '#FFFFFF' },
}
