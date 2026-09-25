// Team administration that needs the service role: inviting members (creates the auth user and
// profile) and revoking sessions. Runs after the caller's membership is checked here, per action.

import { f, nowIso } from '../db.ts'
import { roleAtLeast } from '../rls.ts'
import type { Role } from '../types.ts'
import type { CallerInfo } from './index.ts'
import type { HandlerContext } from './context.ts'

async function callerRole(ctx: HandlerContext, workspaceId: string, userId: string | null): Promise<Role | null> {
  if (!userId) return 'owner' // service-role caller (scheduled job / CI)
  const [m] = await ctx.db.list('workspace_members', { filters: [f.eq('workspace_id', workspaceId), f.eq('user_id', userId), f.eq('status', 'active')], limit: 1 })
  return (m?.role as Role) ?? null
}

export async function inviteMember(ctx: HandlerContext, caller: CallerInfo, input: { workspaceId: string; email: string; role: Role; fullName?: string }) {
  const email = input.email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address')
  const me = await callerRole(ctx, input.workspaceId, caller.userId)
  if (!roleAtLeast(me, 'admin')) throw new Error('Inviting members needs the admin role or higher')
  if (input.role === 'owner' && me !== 'owner') throw new Error('Only an owner can invite another owner')
  if (!ctx.inviteUser) throw new Error('Invitations are not available in this environment')

  const [existingProfile] = await ctx.db.list('profiles', { filters: [f.eq('email', email)], limit: 1 })
  const userId = existingProfile?.id ?? (await ctx.inviteUser(email, input.fullName?.trim() || email.split('@')[0]))
  const [already] = await ctx.db.list('workspace_members', { filters: [f.eq('workspace_id', input.workspaceId), f.eq('user_id', userId)], limit: 1 })
  if (already) throw new Error(already.status === 'invited' ? 'This person already has a pending invite' : 'This person is already a member')

  const [member] = await ctx.db.insert('workspace_members', { workspace_id: input.workspaceId, user_id: userId, role: input.role, status: 'invited', team_ids: [], last_active_at: null })
  await ctx.db.insert('audit_logs', { workspace_id: input.workspaceId, actor_id: caller.userId, actor_name: 'Team admin', action: 'member.invited', target: `${email} as ${input.role}`, meta: {}, ip: null })
  return member
}

export async function revokeSession(ctx: HandlerContext, caller: CallerInfo, input: { workspaceId: string; sessionId: string }) {
  const session = await ctx.db.get('user_sessions', input.sessionId)
  if (!session || session.workspace_id !== input.workspaceId) throw new Error('Session not found')
  const me = await callerRole(ctx, input.workspaceId, caller.userId)
  if (session.user_id !== caller.userId && !roleAtLeast(me, 'admin')) throw new Error('You can only sign out your own sessions')
  await ctx.db.remove('user_sessions', session.id)
  await ctx.db.insert('audit_logs', { workspace_id: input.workspaceId, actor_id: caller.userId, actor_name: 'Security', action: 'session.revoked', target: `${session.device} · ${session.location}`, meta: { at: nowIso() }, ip: null })
  return { revoked: session.id }
}
