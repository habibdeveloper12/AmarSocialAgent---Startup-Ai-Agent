// Plan catalogue for the billing module: prices (AUD, ex. GST), limits and the feature matrix.
// Prices mirror the Stripe price objects the real `billing` handler checks out against.

import type { PlanId, UsageMetric } from '@shared/types.ts'
import { fmt } from '@/lib/utils'

export type Interval = 'month' | 'year'

/** Annual billing saves 20% (charged once per year). */
export const ANNUAL_DISCOUNT = 0.2

export type Limits = Record<UsageMetric, number>

export interface PlanDef {
  id: PlanId
  name: string
  tagline: string
  monthly: number
  limits: Limits
  popular?: boolean
}

export const UNLIMITED = Number.POSITIVE_INFINITY

export const PLANS: PlanDef[] = [
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'For solo operators getting organised across a few channels.',
    monthly: 0,
    limits: { channels: 3, seats: 2, ai_conversations: 500, voice_minutes: 60, scheduled_posts: 30 },
  },
  {
    id: 'growth',
    name: 'Growth',
    tagline: 'For small teams automating replies and publishing every week.',
    monthly: 10,
    limits: { channels: 8, seats: 5, ai_conversations: 2000, voice_minutes: 300, scheduled_posts: 150 },
    popular: true,
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'For busy businesses running AI sales, voice agents and ads.',
    monthly: 20,
    limits: { channels: 20, seats: 15, ai_conversations: 10000, voice_minutes: 1500, scheduled_posts: 1000 },
  },
  {
    id: 'agency',
    name: 'Agency',
    tagline: 'For agencies managing many client workspaces under one brand.',
    monthly: 50,
    limits: { channels: 100, seats: 50, ai_conversations: 50000, voice_minutes: 6000, scheduled_posts: UNLIMITED },
  },
]

export const PLAN_BY_ID = Object.fromEntries(PLANS.map((p) => [p.id, p])) as Record<PlanId, PlanDef>
export const PLAN_RANK: Record<PlanId, number> = { starter: 0, growth: 1, pro: 2, agency: 3 }

export const METRIC_META: Record<UsageMetric, { label: string; unit: string; short: string }> = {
  channels: { label: 'Connected channels', unit: 'channels', short: 'Channels' },
  seats: { label: 'Team seats', unit: 'seats', short: 'Seats' },
  ai_conversations: { label: 'AI conversations', unit: 'conversations / month', short: 'AI conversations' },
  voice_minutes: { label: 'Voice minutes', unit: 'minutes / month', short: 'Voice minutes' },
  scheduled_posts: { label: 'Scheduled posts', unit: 'posts / month', short: 'Scheduled posts' },
}

export const METRIC_ORDER: UsageMetric[] = ['channels', 'seats', 'ai_conversations', 'voice_minutes', 'scheduled_posts']

/** Price per month for display. Annual plans show the discounted monthly equivalent. */
export function monthlyPrice(plan: PlanDef, interval: Interval) {
  return interval === 'year' ? Math.round(plan.monthly * (1 - ANNUAL_DISCOUNT)) : plan.monthly
}

/** Amount charged per billing interval. */
export function intervalPrice(plan: PlanDef, interval: Interval) {
  return interval === 'year' ? monthlyPrice(plan, 'year') * 12 : plan.monthly
}

/** Formats a plan price; the free Starter plan shows as "Free". */
export function priceLabel(amount: number, currency: string) {
  return amount === 0 ? 'Free' : fmt.currency(amount, currency, 0)
}

export function formatLimit(n: number) {
  return Number.isFinite(n) ? n.toLocaleString('en-AU') : 'Unlimited'
}

/** Feature matrix: `true`/`false`, or a string shown as-is. Index order follows PLANS. */
export const FEATURE_GROUPS: { group: string; rows: { label: string; values: [boolean | string, boolean | string, boolean | string, boolean | string] }[] }[] = [
  {
    group: 'Messaging',
    rows: [
      { label: 'Unified inbox', values: [true, true, true, true] },
      { label: 'Saved replies and tags', values: [true, true, true, true] },
      { label: 'Auto-assignment and teams', values: [false, true, true, true] },
      { label: 'SLA and business-hours routing', values: [false, false, true, true] },
    ],
  },
  {
    group: 'AI and voice',
    rows: [
      { label: 'AI sales agents', values: ['1 agent', '3 agents', '10 agents', 'Unlimited'] },
      { label: 'Knowledge base training', values: [true, true, true, true] },
      { label: 'Visual flow builder', values: [false, true, true, true] },
      { label: 'Voice agents and softphone', values: ['Softphone only', true, true, true] },
      { label: 'Outbound call campaigns', values: [false, false, true, true] },
    ],
  },
  {
    group: 'Publishing and ads',
    rows: [
      { label: 'Content calendar', values: [true, true, true, true] },
      { label: 'Approval workflows', values: [false, true, true, true] },
      { label: 'Ads Manager', values: [false, 'Meta only', 'All platforms', 'All platforms'] },
      { label: 'Lead forms', values: [false, true, true, true] },
    ],
  },
  {
    group: 'Workspace',
    rows: [
      { label: 'Analytics and exports', values: ['Basic', true, true, true] },
      { label: 'Scheduled reports', values: [false, false, true, true] },
      { label: 'API and webhooks', values: [false, false, true, true] },
      { label: 'Multiple client workspaces', values: [false, false, false, true] },
      { label: 'White-label branding', values: [false, false, false, true] },
      { label: 'Support', values: ['Email', 'Email and chat', 'Priority', 'Dedicated manager'] },
    ],
  },
]
