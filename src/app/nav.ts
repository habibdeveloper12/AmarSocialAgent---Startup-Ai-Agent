import {
  BarChart3, Bot, CalendarDays, Contact, CreditCard, Inbox, LayoutDashboard, Megaphone, MessageSquareText, Phone, Plug, Settings, Share2,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  badgeKey?: 'inbox' | 'comments' | 'needs_human'
  keywords?: string
}

export const NAV: { group: string; items: NavItem[] }[] = [
  { group: 'Overview', items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, keywords: 'home kpi overview' }] },
  {
    group: 'Engage',
    items: [
      { to: '/inbox', label: 'Unified Inbox', icon: Inbox, badgeKey: 'inbox', keywords: 'messages conversations dm chat' },
      { to: '/comments', label: 'Comments', icon: MessageSquareText, badgeKey: 'comments', keywords: 'engagement replies moderation' },
      { to: '/contacts', label: 'Contacts & CRM', icon: Contact, keywords: 'crm leads pipeline deals people' },
    ],
  },
  { group: 'Publish', items: [{ to: '/publisher', label: 'Publisher', icon: CalendarDays, keywords: 'posts schedule calendar social media library' }] },
  {
    group: 'AI',
    items: [
      { to: '/ai-agents', label: 'AI Sales Agents', icon: Bot, keywords: 'chatbot bot knowledge flow builder' },
      { to: '/voice', label: 'AI Voice Agents', icon: Phone, keywords: 'calls phone softphone campaigns' },
    ],
  },
  { group: 'Grow', items: [{ to: '/ads', label: 'Ads Manager', icon: Megaphone, keywords: 'campaigns meta google tiktok linkedin leads' }] },
  { group: 'Insights', items: [{ to: '/analytics', label: 'Analytics', icon: BarChart3, keywords: 'reports export metrics' }] },
  {
    group: 'Workspace',
    items: [
      { to: '/channels', label: 'Channels', icon: Share2, keywords: 'connections accounts connect' },
      { to: '/integrations', label: 'Integrations', icon: Plug, keywords: 'hubspot zapier webhooks api keys' },
      { to: '/settings', label: 'Settings', icon: Settings, keywords: 'team roles profile branding security' },
      { to: '/billing', label: 'Billing', icon: CreditCard, keywords: 'plan usage invoices subscription' },
    ],
  },
]

export const ALL_NAV = NAV.flatMap((g) => g.items)
