// Copy for the public landing page. Australian English; keep claims to what the product actually does.
import { BarChart3, Bot, Building2, CalendarDays, Contact, Inbox, Megaphone, Phone, type LucideIcon } from 'lucide-react'
import type { ChannelType } from '@shared/channels.ts'

export const LANDING_CHANNELS: ChannelType[] = [
  'facebook', 'instagram', 'whatsapp', 'telegram', 'email', 'sms', 'live_chat', 'google_business', 'linkedin', 'tiktok', 'youtube', 'wordpress',
]

export const FEATURES: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Inbox, title: 'One inbox for every channel', body: 'Facebook, Instagram, WhatsApp, email, SMS, Telegram and website chat land in one shared inbox, with assignment, notes and saved replies.' },
  { icon: Bot, title: 'AI sales agent that knows your business', body: 'Train it on your services, prices and FAQs. It answers in seconds, qualifies leads and hands over to a person when it should.' },
  { icon: Phone, title: 'AI voice agent', body: 'Calls new leads back within a minute, answers questions, books appointments and logs a summary of every call.' },
  { icon: CalendarDays, title: 'Publisher and AI blog autopilot', body: 'Write once, tailor per channel and schedule. The autopilot writes SEO-ready blog articles for your WordPress site on a schedule.' },
  { icon: Contact, title: 'CRM and sales pipeline', body: 'Every conversation builds a contact record with lead score, qualification answers, deals and a full timeline.' },
  { icon: Megaphone, title: 'Ads manager', body: 'Track spend, leads and cost per lead across ad platforms, and send new ad leads straight to your AI agent.' },
  { icon: BarChart3, title: 'Analytics that owners understand', body: 'Response times, AI resolution rate, revenue from leads and team performance in clear dashboards and exports.' },
  { icon: Building2, title: 'Built for agencies', body: 'Run many client workspaces from one login, with roles and permissions, client read-only access and your own branding.' },
]

export const STEPS = [
  { title: 'Connect your channels', body: 'Link your Facebook Page, Instagram, WhatsApp, email inbox and website chat in a few clicks.' },
  { title: 'Teach your AI agent', body: 'Add your services, prices and FAQs, or paste your website address and let it learn from your pages.' },
  { title: 'Let it work while you sleep', body: 'The AI replies instantly, books and qualifies leads, and your team steps in only when it matters.' },
]

export const SHOWCASE: { key: string; src: string; title: string; body: string }[] = [
  { key: 'inbox', src: '/landing/inbox.jpg', title: 'Unified inbox', body: 'Every customer message in one place, with an AI-suggested reply based on your own business knowledge.' },
  { key: 'agent', src: '/landing/agent.jpg', title: 'AI sales agent', body: 'See exactly which knowledge the AI used, how confident it was, and correct it in one click.' },
  { key: 'publisher', src: '/landing/publisher.jpg', title: 'Publisher', body: 'Plan a month of posts across every channel on one calendar.' },
  { key: 'voice', src: '/landing/voice.jpg', title: 'AI voice calls', body: 'Recordings, transcripts, sentiment and outcomes for every AI and team call.' },
  { key: 'dashboard', src: '/landing/dashboard.jpg', title: 'Dashboard', body: 'The numbers a business owner checks every morning, on one screen.' },
]

export const FAQS = [
  { q: 'Do I need technical skills to set it up?', a: 'No. You connect your accounts with your existing logins and teach the AI agent by typing your FAQs or pasting your website address.' },
  { q: 'Will the AI make things up?', a: 'The agent only answers from the knowledge you give it. When it is not confident, it sends a holding message and passes the conversation to your team.' },
  { q: 'Can I try it before paying?', a: 'Yes. The Starter plan is free forever, and the live demo lets you explore a fully set-up business without signing up.' },
  { q: 'I run an agency. Can my clients log in?', a: 'Yes. Each client gets their own workspace, and you choose their role, from read-only viewer to full admin.' },
]
