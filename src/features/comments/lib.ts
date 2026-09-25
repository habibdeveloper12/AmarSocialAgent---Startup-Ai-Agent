// Comments & Engagement helpers: sentiment/status metadata, rule matching and feed filters.

import { AlertTriangle, HelpCircle, Meh, Smile, Target, type LucideIcon } from 'lucide-react'
import { CHANNELS, channelSupports, type ChannelType } from '@shared/channels.ts'
import { f, type Filter } from '@shared/db.ts'
import type { Comment, CommentRule, Sentiment } from '@shared/types.ts'

export type BadgeTone = 'success' | 'muted' | 'danger' | 'info' | 'primary' | 'warning'

export const SENTIMENTS: { value: Sentiment; label: string; icon: LucideIcon; tone: BadgeTone }[] = [
  { value: 'lead', label: 'Lead', icon: Target, tone: 'primary' },
  { value: 'question', label: 'Question', icon: HelpCircle, tone: 'info' },
  { value: 'negative', label: 'Negative', icon: AlertTriangle, tone: 'danger' },
  { value: 'positive', label: 'Positive', icon: Smile, tone: 'success' },
  { value: 'neutral', label: 'Neutral', icon: Meh, tone: 'muted' },
]
export const SENTIMENT_META = Object.fromEntries(SENTIMENTS.map((s) => [s.value, s])) as Record<Sentiment, (typeof SENTIMENTS)[number]>

export type StatusFilter = 'all' | 'unreplied' | 'replied' | 'hidden'
export const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'unreplied', label: 'Unreplied' },
  { value: 'replied', label: 'Replied' },
  { value: 'hidden', label: 'Hidden' },
]

export interface FeedFilters {
  channel: ChannelType | 'all'
  postId: string | 'all'
  sentiment: Sentiment | 'all'
  status: StatusFilter
  term: string
}

export const DEFAULT_FILTERS: FeedFilters = { channel: 'all', postId: 'all', sentiment: 'all', status: 'all', term: '' }

/** Channel types whose comments this module can show. */
export const COMMENT_CHANNELS = (Object.keys(CHANNELS) as ChannelType[]).filter((t) => channelSupports(t, 'can_read_comments'))

/** A post key (post_id, or the title for comments that arrived without a post id). */
export const postKey = (c: Pick<Comment, 'post_id' | 'post_title'>) => c.post_id ?? `title:${c.post_title}`

/** Top-level, non-deleted comments matching everything except the named facet (for facet counts). */
export function matches(c: Comment, fl: FeedFilters, skip?: keyof FeedFilters): boolean {
  if (c.parent_id || c.status === 'deleted') return false
  if (skip !== 'channel' && fl.channel !== 'all' && c.channel_type !== fl.channel) return false
  if (skip !== 'postId' && fl.postId !== 'all' && postKey(c) !== fl.postId) return false
  if (skip !== 'sentiment' && fl.sentiment !== 'all' && c.sentiment !== fl.sentiment) return false
  if (skip !== 'status' && fl.status !== 'all' && c.status !== fl.status) return false
  if (skip !== 'term' && fl.term) {
    const t = fl.term.toLowerCase()
    if (!c.body.toLowerCase().includes(t) && !c.author_name.toLowerCase().includes(t) && !c.post_title.toLowerCase().includes(t)) return false
  }
  return true
}

/** Server-side filters for the paginated feed (top-level comments only). */
export function feedFilters(fl: FeedFilters): Filter[] {
  const out: Filter[] = [f.is('parent_id', null), f.neq('status', 'deleted')]
  if (fl.channel !== 'all') out.push(f.eq('channel_type', fl.channel))
  if (fl.postId !== 'all') out.push(fl.postId.startsWith('title:') ? f.eq('post_title', fl.postId.slice(6)) : f.eq('post_id', fl.postId))
  if (fl.sentiment !== 'all') out.push(f.eq('sentiment', fl.sentiment))
  if (fl.status !== 'all') out.push(f.eq('status', fl.status))
  if (fl.term) out.push(f.search(['body', 'author_name', 'post_title'], fl.term))
  return out
}

// ─── Rules ────────────────────────────────────────────────────────────────

export const RULE_ACTIONS: { value: CommentRule['action']; label: string; short: string; description: string }[] = [
  { value: 'auto_reply', label: 'Auto reply publicly', short: 'Auto reply', description: 'Post a public reply under the comment.' },
  { value: 'auto_dm', label: 'Send a private DM', short: 'Auto DM', description: 'Message the commenter privately and open a conversation in the inbox.' },
  { value: 'tag', label: 'Tag the comment', short: 'Tag', description: 'Label the comment (tagging as “lead” also sets its sentiment).' },
  { value: 'hide', label: 'Hide as spam', short: 'Hide', description: 'Hide the comment from the public post.' },
]
export const RULE_ACTION_META = Object.fromEntries(RULE_ACTIONS.map((a) => [a.value, a])) as Record<CommentRule['action'], (typeof RULE_ACTIONS)[number]>

export function ruleAppliesTo(rule: Pick<CommentRule, 'channel_types'>, channel: ChannelType) {
  return rule.channel_types.length === 0 || rule.channel_types.includes(channel)
}

/** Same logic as the server (handlers/inbound.ts ingestComment): first enabled rule whose keyword appears wins. */
export function findMatchingRule(rules: CommentRule[], text: string, channel: ChannelType): { rule: CommentRule; keyword: string } | null {
  const lower = text.toLowerCase()
  for (const rule of rules) {
    if (!rule.enabled || !ruleAppliesTo(rule, channel)) continue
    const keyword = rule.keywords.find((k) => k && lower.includes(k.toLowerCase()))
    if (keyword) return { rule, keyword }
  }
  return null
}

/** Why a rule did not match (for the tester's per-rule breakdown). */
export function ruleMissReason(rule: CommentRule, text: string, channel: ChannelType): string | null {
  if (!rule.enabled) return 'Rule is paused'
  if (!ruleAppliesTo(rule, channel)) return `Not active on ${CHANNELS[channel].shortLabel}`
  const lower = text.toLowerCase()
  if (!rule.keywords.some((k) => k && lower.includes(k.toLowerCase()))) return 'No keyword found'
  return null
}
