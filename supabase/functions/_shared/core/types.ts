// Row types for every table. Mirrors supabase/migrations/0002_core.sql.
// Timestamps are ISO strings; uuids are strings.

import type { AdPlatform, ChannelType, PostType } from './channels.ts'

export type Role = 'owner' | 'admin' | 'manager' | 'agent' | 'viewer'
export type PlanId = 'starter' | 'growth' | 'pro' | 'agency'

interface Base {
  id: string
  created_at: string
}
interface Tenant extends Base {
  workspace_id: string
}

export interface BusinessHours {
  timezone?: string
  days: { day: number; open: boolean; start: string; end: string }[]
}

export interface Agency extends Base {
  name: string
  owner_id: string
  white_label: { enabled: boolean; logo_url: string | null; primary_colour: string; custom_domain: string | null; app_name: string | null; hide_powered_by: boolean }
}

export interface Workspace extends Base {
  agency_id: string | null
  name: string
  slug: string
  industry: string
  logo_url: string | null
  brand_colour: string
  timezone: string
  currency: string
  business_hours: BusinessHours
  is_agency_hq: boolean
}

export interface Profile extends Base {
  full_name: string
  email: string
  avatar_url: string | null
  title: string | null
  two_factor_enabled: boolean
}

export interface WorkspaceMember extends Tenant {
  user_id: string
  role: Role
  status: 'active' | 'invited' | 'suspended'
  team_ids: string[]
  last_active_at: string | null
}

export interface Team extends Tenant {
  name: string
  member_ids: string[]
  description: string | null
}

export type ChannelHealth = 'connected' | 'expiring' | 'error' | 'disconnected'

export interface ChannelSettings {
  signature: string
  working_hours: 'workspace' | 'always' | 'custom'
  custom_hours?: BusinessHours
  ai_agent_id: string | null
  auto_assign: boolean
  /** Messenger / Instagram welcome screen. */
  welcome?: { greeting: string; ice_breakers: string[] }
  /** App-scoped id of the Facebook user who connected this channel (for Meta's deauthorise callback). */
  meta_user_id?: string
}

export interface Channel extends Tenant {
  type: ChannelType
  name: string
  handle: string
  avatar_url: string | null
  external_id: string
  status: ChannelHealth
  token_expires_at: string | null
  error_message: string | null
  settings: ChannelSettings
  followers: number
  connected_at: string | null
  last_synced_at: string | null
}

export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'unqualified' | 'customer' | 'lost'

export interface Contact extends Tenant {
  name: string
  email: string | null
  phone: string | null
  avatar_url: string | null
  company: string | null
  city: string | null
  lead_status: LeadStatus
  lead_score: number
  deal_value: number
  tags: string[]
  owner_id: string | null
  source: string
  custom: Record<string, string | number | boolean | null>
  qualification: { question: string; answer: string }[]
  crm_sync: { provider: string; status: 'synced' | 'pending' | 'error' | 'off'; synced_at: string | null; external_id: string | null }
  do_not_call: boolean
  consent_sms: boolean
  last_seen_at: string | null
  merged_into: string | null
}

export interface ContactIdentity extends Tenant {
  contact_id: string
  channel_type: ChannelType
  channel_id: string | null
  external_id: string
  handle: string
}

export type ConversationStatus = 'open' | 'snoozed' | 'closed'

export interface Conversation extends Tenant {
  contact_id: string
  channel_id: string
  channel_type: ChannelType
  status: ConversationStatus
  handled_by: 'bot' | 'human'
  needs_human: boolean
  assignee_id: string | null
  ai_agent_id: string | null
  unread_count: number
  last_message_at: string
  last_message_preview: string
  last_inbound_at: string | null
  tags: string[]
  snoozed_until: string | null
  priority: 'low' | 'normal' | 'high' | 'urgent'
  subject: string | null
}

export type SenderType = 'contact' | 'ai' | 'human' | 'system'
export type MessageKind = 'text' | 'image' | 'video' | 'audio' | 'file' | 'template' | 'note'

export interface Attachment {
  type: 'image' | 'video' | 'audio' | 'file'
  url: string
  name: string
  size?: number
  duration?: number
}

export interface Message extends Tenant {
  conversation_id: string
  direction: 'inbound' | 'outbound'
  sender_type: SenderType
  sender_id: string | null
  kind: MessageKind
  body: string
  attachments: Attachment[]
  status: 'queued' | 'sent' | 'delivered' | 'read' | 'failed'
  meta: { confidence?: number; knowledge_ids?: string[]; flow_node?: string; template?: string; quick_replies?: string[]; error?: string }
  /** Platform message id (e.g. Meta mid): de-duplicates webhook retries. */
  external_id?: string | null
}

export type PostStatus = 'draft' | 'pending_approval' | 'approved' | 'scheduled' | 'published' | 'failed'

export interface Post extends Tenant {
  body: string
  post_type: PostType
  status: PostStatus
  scheduled_at: string | null
  published_at: string | null
  media_ids: string[]
  created_by: string | null
  approved_by: string | null
  recurrence: 'none' | 'daily' | 'weekly' | 'monthly'
  first_comment: string | null
  tags: string[]
  error: string | null
  approval_note: string | null
}

export interface PostMetrics {
  likes: number
  comments: number
  shares: number
  reach: number
  impressions: number
  clicks: number
}

export interface PostTarget extends Tenant {
  post_id: string
  channel_id: string
  channel_type: ChannelType
  body_override: string | null
  status: 'pending' | 'scheduled' | 'publishing' | 'published' | 'failed'
  external_id: string | null
  error: string | null
  attempts: number
  published_at: string | null
  metrics: PostMetrics
}

export interface MediaAsset extends Tenant {
  type: 'image' | 'video'
  url: string
  thumbnail_url: string | null
  name: string
  width: number
  height: number
  size: number
  alt_text: string
  duration: number | null
  folder: string
}

export type Sentiment = 'positive' | 'neutral' | 'negative' | 'question' | 'lead'

export interface Comment extends Tenant {
  channel_id: string
  channel_type: ChannelType
  post_id: string | null
  post_title: string
  post_thumbnail: string | null
  contact_id: string | null
  parent_id: string | null
  author_name: string
  author_avatar: string | null
  is_own: boolean
  body: string
  sentiment: Sentiment
  status: 'unreplied' | 'replied' | 'hidden' | 'deleted'
  liked: boolean
  ai_suggestion: string | null
  rule_id: string | null
  /** Platform comment id: needed to reply to, hide or delete it on the platform. */
  external_id?: string | null
}

export interface CommentRule extends Tenant {
  name: string
  keywords: string[]
  channel_types: ChannelType[]
  action: 'auto_reply' | 'auto_dm' | 'tag' | 'hide'
  reply_text: string | null
  tag: string | null
  enabled: boolean
  match_count: number
}

export interface FlowNode {
  id: string
  type: string
  position: { x: number; y: number }
  data: Record<string, any>
}
export interface FlowEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string | null
  label?: string
}

export interface HandoffRules {
  confidence_threshold: number
  keywords: string[]
  on_request: boolean
  business_hours: 'never' | 'inside' | 'outside'
  lead_score_threshold: number | null
  route_to: { type: 'team' | 'user' | 'round_robin'; id: string | null }
  holding_message: string
}

export interface QualificationQuestion {
  id: string
  question: string
  property: string
  weight: number
  qualifying_answers: string[]
}

export interface AiAgent extends Tenant {
  name: string
  avatar: string
  personality: string
  tone: number
  language: string
  greeting: string
  instructions: string
  status: 'active' | 'paused' | 'draft'
  channel_ids: string[]
  handoff: HandoffRules
  qualification: { questions: QualificationQuestion[]; qualified_threshold: number; qualified_outcome: string; unqualified_outcome: string }
  stats: { conversations: number; resolution_rate: number; handoff_rate: number; csat: number; qualified_leads: number }
  last_trained_at: string | null
}

export interface AiFlow extends Tenant {
  agent_id: string
  name: string
  nodes: FlowNode[]
  edges: FlowEdge[]
  updated_at: string
}

export type KnowledgeType = 'faq' | 'document' | 'url' | 'service' | 'pricing' | 'area' | 'correction'

export interface KnowledgeItem extends Tenant {
  agent_id: string
  type: KnowledgeType
  title: string
  content: string
  source_url: string | null
  status: 'ready' | 'processing' | 'failed'
  embedding: number[] | null
  tokens: number
}

export interface HandoffEvent extends Tenant {
  conversation_id: string
  agent_id: string | null
  reason: string
  rule: string
  confidence: number | null
  resolved_at: string | null
}

export interface AiLog extends Tenant {
  agent_id: string
  conversation_id: string | null
  question: string
  answer: string
  confidence: number
  knowledge_ids: string[]
  rating: 'up' | 'down' | null
  corrected: boolean
}

export interface VoiceAgent extends Tenant {
  name: string
  voice_id: string
  language: string
  accent: string
  speed: number
  personality: string
  greeting: string
  instructions: string
  knowledge_agent_id: string | null
  status: 'active' | 'paused' | 'draft'
  use_cases: { inbound: boolean; missed_call_callback: boolean; speed_to_lead: boolean; outbound: boolean }
}

export interface VoiceFlow extends Tenant {
  voice_agent_id: string
  nodes: FlowNode[]
  edges: FlowEdge[]
  updated_at: string
}

export interface PhoneNumber extends Tenant {
  number: string
  friendly_name: string
  country: string
  type: 'local' | 'mobile' | 'toll_free'
  voice_agent_id: string | null
  routing: 'ai' | 'team' | 'user'
  route_target_id: string | null
  business_hours_only: boolean
  after_hours: 'voicemail' | 'ai' | 'forward'
  monthly_cost: number
  status: 'active' | 'pending'
  capabilities: { voice: boolean; sms: boolean }
}

export type CallOutcome = 'booked' | 'qualified' | 'callback' | 'not_interested' | 'voicemail' | 'transferred' | 'no_answer' | 'resolved'

export interface TranscriptLine {
  speaker: 'agent' | 'contact' | 'human'
  text: string
  t: number
}

export interface Call extends Tenant {
  contact_id: string | null
  voice_agent_id: string | null
  phone_number_id: string | null
  campaign_id: string | null
  direction: 'inbound' | 'outbound'
  status: 'ringing' | 'in_progress' | 'completed' | 'missed' | 'voicemail' | 'failed'
  outcome: CallOutcome | null
  handled_by: 'ai' | 'human'
  agent_user_id: string | null
  use_case: 'inbound' | 'missed_call_callback' | 'speed_to_lead' | 'outbound' | 'manual'
  from_number: string
  to_number: string
  started_at: string
  duration_sec: number
  cost: number
  recording_url: string | null
  transcript: TranscriptLine[]
  summary: string | null
  sentiment: 'positive' | 'neutral' | 'negative' | null
  notes: string | null
}

export interface CallCampaign extends Tenant {
  name: string
  voice_agent_id: string
  status: 'draft' | 'scheduled' | 'running' | 'paused' | 'completed'
  contact_ids: string[]
  schedule_start: string | null
  call_window: { start: string; end: string; days: number[]; timezone: string }
  retry: { max_attempts: number; interval_minutes: number }
  consent_confirmed: boolean
  dnc_list: string[]
  stats: { total: number; called: number; connected: number; booked: number }
}

export interface AdAccount extends Tenant {
  platform: AdPlatform
  name: string
  external_id: string
  currency: string
  status: 'connected' | 'error' | 'disconnected'
  connected_at: string | null
  cpl_target: number
}

export type AdStatus = 'active' | 'paused' | 'ended' | 'rejected' | 'draft' | 'in_review'

export interface AdCampaign extends Tenant {
  ad_account_id: string
  platform: AdPlatform
  name: string
  objective: 'leads' | 'traffic' | 'sales' | 'awareness' | 'engagement' | 'messages'
  status: AdStatus
  daily_budget: number
  start_date: string
  end_date: string | null
  audience: { locations: string[]; age_min: number; age_max: number; interests: string[]; genders: 'all' | 'male' | 'female' }
}

export interface AdTotals {
  spend: number
  impressions: number
  clicks: number
  leads: number
  revenue: number
}

export interface AdSet extends Tenant {
  campaign_id: string
  name: string
  status: AdStatus
  daily_budget: number
  audience_summary: string
  totals: AdTotals
}

export interface Ad extends Tenant {
  campaign_id: string
  ad_set_id: string
  name: string
  status: AdStatus
  creative: { headline: string; body: string; media_url: string | null; cta: string }
  rejection_reason: string | null
  totals: AdTotals
}

export interface AdMetricDaily extends Tenant {
  campaign_id: string
  date: string
  spend: number
  impressions: number
  clicks: number
  leads: number
  revenue: number
}

export interface LeadForm extends Tenant {
  ad_account_id: string
  campaign_id: string | null
  platform: AdPlatform
  name: string
  fields: string[]
  routing: { inbox: boolean; ai_agent_id: string | null; voice_agent_id: string | null; speed_to_lead: boolean }
  leads_count: number
}

export interface LeadSubmission extends Tenant {
  lead_form_id: string
  contact_id: string
  data: Record<string, string>
  routed: { inbox: boolean; ai: boolean; voice_call_id: string | null }
}

export interface AdAlert extends Tenant {
  campaign_id: string | null
  type: 'spend_spike' | 'cpl_above_target' | 'ad_rejected' | 'budget_depleted'
  severity: 'info' | 'warning' | 'critical'
  message: string
  resolved: boolean
}

export interface PipelineStage {
  id: string
  name: string
  colour: string
  probability: number
}

export interface Pipeline extends Tenant {
  name: string
  stages: PipelineStage[]
}

export interface Deal extends Tenant {
  pipeline_id: string
  stage_id: string
  contact_id: string
  title: string
  value: number
  owner_id: string | null
  expected_close: string | null
  position: number
}

export interface Task extends Tenant {
  contact_id: string | null
  title: string
  due_at: string | null
  done: boolean
  assignee_id: string | null
}

export interface Note extends Tenant {
  contact_id: string
  body: string
  author_id: string | null
}

export interface Integration extends Tenant {
  provider: string
  status: 'connected' | 'disconnected' | 'error'
  config: Record<string, any>
  connected_at: string | null
  last_sync_at: string | null
}

export interface Webhook extends Tenant {
  url: string
  events: string[]
  secret: string
  enabled: boolean
  deliveries: { id: string; event: string; status: number; at: string; duration_ms: number }[]
}

export interface ApiKey extends Tenant {
  name: string
  prefix: string
  key_hash: string
  scopes: string[]
  last_used_at: string | null
  revoked: boolean
}

export interface Notification extends Tenant {
  user_id: string | null
  type: 'message' | 'handoff' | 'post_failed' | 'ad_alert' | 'call' | 'lead' | 'mention' | 'system'
  title: string
  body: string
  link: string | null
  read: boolean
}

export interface AuditLog extends Tenant {
  actor_id: string | null
  actor_name: string
  action: string
  target: string
  meta: Record<string, any>
  ip: string | null
}

export interface Subscription extends Tenant {
  plan: PlanId
  status: 'trialing' | 'active' | 'past_due' | 'cancelled'
  interval: 'month' | 'year'
  seats: number
  current_period_end: string
  stripe_customer_id: string | null
}

export type UsageMetric = 'channels' | 'seats' | 'ai_conversations' | 'voice_minutes' | 'scheduled_posts'

export interface UsageRecord extends Tenant {
  metric: UsageMetric
  period: string
  quantity: number
}

export interface Invoice extends Tenant {
  number: string
  amount: number
  currency: string
  status: 'paid' | 'open' | 'void'
  issued_at: string
  period_label: string
}

export interface SavedReply extends Tenant {
  title: string
  shortcut: string
  body: string
}

export interface Tag extends Tenant {
  name: string
  colour: string
}

export interface ContactProperty extends Tenant {
  key: string
  label: string
  type: 'text' | 'number' | 'select' | 'date' | 'boolean'
  options: string[]
}

export interface UserSession extends Tenant {
  user_id: string
  device: string
  location: string
  ip: string
  last_active_at: string
  current: boolean
}

export interface ReportSchedule extends Tenant {
  name: string
  tab: string
  frequency: 'daily' | 'weekly' | 'monthly'
  recipients: string[]
  next_run_at: string
  enabled: boolean
}

export interface ChannelMetricDaily extends Tenant {
  channel_id: string
  date: string
  followers: number
  reach: number
  impressions: number
  engagement: number
}

export interface NotificationPrefs extends Tenant {
  user_id: string
  prefs: Record<string, { in_app: boolean; email: boolean; slack: boolean; push: boolean }>
}

/** Map of table name → row type. Drives the generic data client. */
/** WordPress article written in the app (usually by the AI writer) and published to a connected site. */
export interface BlogPost extends Tenant {
  updated_at: string
  channel_id: string
  topic: string
  focus_keyword: string
  title: string
  slug: string
  meta_title: string
  meta_description: string
  excerpt: string
  /** HTML */
  content: string
  categories: string[]
  tags: string[]
  featured_image_url: string | null
  featured_image_alt: string
  status: 'draft' | 'scheduled' | 'published' | 'failed'
  scheduled_at: string | null
  published_at: string | null
  wp_post_id: number | null
  url: string | null
  seo_score: number
  error: string | null
  created_by: string | null
}

export interface Tables {
  blog_posts: BlogPost
  agencies: Agency
  workspaces: Workspace
  profiles: Profile
  workspace_members: WorkspaceMember
  teams: Team
  channels: Channel
  contacts: Contact
  contact_identities: ContactIdentity
  conversations: Conversation
  messages: Message
  posts: Post
  post_targets: PostTarget
  media_assets: MediaAsset
  comments: Comment
  comment_rules: CommentRule
  ai_agents: AiAgent
  ai_flows: AiFlow
  knowledge_items: KnowledgeItem
  handoff_events: HandoffEvent
  ai_logs: AiLog
  voice_agents: VoiceAgent
  voice_flows: VoiceFlow
  phone_numbers: PhoneNumber
  calls: Call
  call_campaigns: CallCampaign
  ad_accounts: AdAccount
  ad_campaigns: AdCampaign
  ad_sets: AdSet
  ads: Ad
  ad_metrics_daily: AdMetricDaily
  ad_alerts: AdAlert
  lead_forms: LeadForm
  lead_submissions: LeadSubmission
  pipelines: Pipeline
  deals: Deal
  tasks: Task
  notes: Note
  integrations: Integration
  webhooks: Webhook
  api_keys: ApiKey
  notifications: Notification
  notification_prefs: NotificationPrefs
  audit_logs: AuditLog
  subscriptions: Subscription
  usage_records: UsageRecord
  invoices: Invoice
  saved_replies: SavedReply
  tags: Tag
  contact_properties: ContactProperty
  user_sessions: UserSession
  report_schedules: ReportSchedule
  channel_metrics_daily: ChannelMetricDaily
}

export type TableName = keyof Tables
export type Row<T extends TableName> = Tables[T]

/** Tables not scoped by workspace_id */
export const GLOBAL_TABLES: TableName[] = ['agencies', 'workspaces', 'profiles']
