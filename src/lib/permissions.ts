// Permissions matrix used by the UI (hide/disable actions). The database enforces the same
// rules with RLS (supabase/migrations/*_rls.sql), so the UI is a convenience, not the guard.

import { ROLE_RANK } from '@shared/rls.ts'
import type { Role } from '@shared/types.ts'

export const ROLES: { value: Role; label: string; description: string }[] = [
  { value: 'owner', label: 'Owner', description: 'Full access including billing, deleting the workspace and managing owners.' },
  { value: 'admin', label: 'Admin', description: 'Manage team, channels, integrations and all settings except billing.' },
  { value: 'manager', label: 'Manager', description: 'Configure AI agents, ads, rules and approve posts. Cannot change channels or team.' },
  { value: 'agent', label: 'Agent', description: 'Reply to conversations and comments, draft posts, manage contacts and calls.' },
  { value: 'viewer', label: 'Viewer', description: 'Read-only access to everything, including analytics. Ideal for clients.' },
]

export const PERMISSIONS = {
  'inbox.reply': { label: 'Reply to conversations', min: 'agent' },
  'inbox.assign': { label: 'Assign and close conversations', min: 'agent' },
  'comments.moderate': { label: 'Reply, hide and delete comments', min: 'agent' },
  'comments.rules': { label: 'Manage comment auto-rules', min: 'manager' },
  'publisher.draft': { label: 'Create and edit drafts', min: 'agent' },
  'publisher.approve': { label: 'Approve and schedule posts', min: 'manager' },
  'contacts.edit': { label: 'Create, edit and import contacts', min: 'agent' },
  'contacts.delete': { label: 'Delete and merge contacts', min: 'manager' },
  'ai.manage': { label: 'Build and train AI agents', min: 'manager' },
  'voice.call': { label: 'Use the softphone', min: 'agent' },
  'voice.manage': { label: 'Configure voice agents and campaigns', min: 'manager' },
  'voice.numbers': { label: 'Buy and route phone numbers', min: 'admin' },
  'ads.manage': { label: 'Edit campaigns and budgets', min: 'manager' },
  'ads.connect': { label: 'Connect ad accounts', min: 'admin' },
  'channels.manage': { label: 'Connect and configure channels', min: 'admin' },
  'integrations.manage': { label: 'Manage integrations, webhooks and API keys', min: 'admin' },
  'analytics.export': { label: 'Export and schedule reports', min: 'agent' },
  'settings.manage': { label: 'Edit workspace settings', min: 'admin' },
  'team.manage': { label: 'Invite members and change roles', min: 'admin' },
  'billing.manage': { label: 'Change plan and payment details', min: 'owner' },
  'whitelabel.manage': { label: 'Agency white-label settings', min: 'owner' },
  'simulate.run': { label: 'Run demo simulations', min: 'agent' },
} as const satisfies Record<string, { label: string; min: Role }>

export type Permission = keyof typeof PERMISSIONS

export function can(role: Role | null | undefined, permission: Permission): boolean {
  if (!role) return false
  return ROLE_RANK[role] >= ROLE_RANK[PERMISSIONS[permission].min]
}

export function permissionHint(permission: Permission): string {
  const min = PERMISSIONS[permission].min
  return `Requires the ${min[0].toUpperCase() + min.slice(1)} role or higher`
}
