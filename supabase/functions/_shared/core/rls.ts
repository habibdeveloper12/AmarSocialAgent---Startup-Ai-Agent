// Minimum role to write each workspace table. Mirrors supabase/migrations/*_rls.sql so demo mode
// enforces the same rules as Postgres RLS. 'service' = only server-side code may write.

import type { Role, TableName } from './types.ts'

export const ROLE_RANK: Record<Role, number> = { owner: 5, admin: 4, manager: 3, agent: 2, viewer: 1 }

export const WRITE_ROLE: Partial<Record<TableName, Role | 'service' | 'self'>> = {
  contacts: 'agent', contact_identities: 'agent', conversations: 'agent', messages: 'agent', comments: 'agent', tasks: 'agent',
  notes: 'agent', deals: 'agent', calls: 'agent', posts: 'agent', post_targets: 'agent', media_assets: 'agent', handoff_events: 'agent',
  ai_logs: 'agent', lead_submissions: 'agent', ad_alerts: 'agent', notifications: 'agent',
  ai_agents: 'manager', ai_flows: 'manager', knowledge_items: 'manager', voice_agents: 'manager', voice_flows: 'manager',
  call_campaigns: 'manager', comment_rules: 'manager', ad_campaigns: 'manager', ad_sets: 'manager', ads: 'manager',
  lead_forms: 'manager', pipelines: 'manager', saved_replies: 'manager', tags: 'manager', report_schedules: 'manager',
  channels: 'admin', teams: 'admin', phone_numbers: 'admin', ad_accounts: 'admin', integrations: 'admin', webhooks: 'admin',
  api_keys: 'admin', contact_properties: 'admin', workspace_members: 'admin', workspaces: 'admin',
  subscriptions: 'service', usage_records: 'service', invoices: 'service', ad_metrics_daily: 'service',
  channel_metrics_daily: 'service', audit_logs: 'service', user_sessions: 'service', agencies: 'owner',
  notification_prefs: 'self', profiles: 'self',
}

export function roleAtLeast(role: Role | null | undefined, min: Role): boolean {
  return !!role && ROLE_RANK[role] >= ROLE_RANK[min]
}
