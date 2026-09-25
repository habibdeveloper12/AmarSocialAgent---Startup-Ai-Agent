// Conversation mutations: assign, snooze, close/reopen, priority, tags, take over / hand back to AI.

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { f } from '@shared/db.ts'
import type { Conversation } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { fmt } from '@/lib/utils'

export function useConversationActions(conv: Conversation | null | undefined) {
  const { backend, user, profile, members } = useWorkspace()
  const qc = useQueryClient()
  const me = user?.id ?? null
  const myName = profile?.full_name ?? 'An agent'

  const invalidate = (...tables: string[]) => tables.forEach((t) => qc.invalidateQueries({ queryKey: [t] }))

  const run = useMutation({
    mutationFn: async ({ patch, system }: { patch: Partial<Conversation>; system?: string; success?: string }) => {
      if (!conv) throw new Error('No conversation selected')
      const updated = await backend.db.update('conversations', conv.id, patch)
      if (system) {
        await backend.db.insert('messages', {
          workspace_id: conv.workspace_id, conversation_id: conv.id, direction: 'outbound', sender_type: 'system', sender_id: me,
          kind: 'text', body: system, attachments: [], status: 'sent', meta: {},
        })
      }
      return updated
    },
    onSuccess: (_r, v) => {
      invalidate('conversations', 'messages')
      if (v.success) toast.success(v.success)
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Something went wrong'),
  })

  const takeOver = useMutation({
    mutationFn: async () => {
      if (!conv) throw new Error('No conversation selected')
      await backend.db.update('conversations', conv.id, { handled_by: 'human', needs_human: false, assignee_id: me, status: 'open', snoozed_until: null })
      await backend.db.updateWhere('handoff_events', [f.eq('conversation_id', conv.id), f.is('resolved_at', null)], { resolved_at: new Date().toISOString() })
      await backend.db.insert('messages', {
        workspace_id: conv.workspace_id, conversation_id: conv.id, direction: 'outbound', sender_type: 'system', sender_id: me,
        kind: 'text', body: `${myName} took over from AI`, attachments: [], status: 'sent', meta: {},
      })
    },
    onSuccess: () => {
      invalidate('conversations', 'messages', 'handoff_events')
      toast.success('You’re now handling this conversation')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not take over'),
  })

  const nameOf = (id: string | null) => members.find((m) => m.user_id === id)?.profile?.full_name ?? 'Unassigned'

  return {
    pending: run.isPending || takeOver.isPending,
    takingOver: takeOver.isPending,
    takeOver: () => takeOver.mutate(),
    handBack: () => run.mutate({ patch: { handled_by: 'bot', needs_human: false }, system: `${myName} handed the conversation back to AI`, success: 'Handed back to AI' }),
    assign: (userId: string | null) =>
      run.mutate({
        patch: { assignee_id: userId },
        system: userId ? `${myName} assigned this conversation to ${userId === me ? 'themselves' : nameOf(userId)}` : `${myName} unassigned this conversation`,
        success: userId ? `Assigned to ${userId === me ? 'you' : nameOf(userId)}` : 'Conversation unassigned',
      }),
    snooze: (until: Date, label: string) =>
      run.mutate({ patch: { status: 'snoozed', snoozed_until: until.toISOString() }, system: `${myName} snoozed until ${fmt.dateTime(until.toISOString())}`, success: `Snoozed · ${label}` }),
    close: () => run.mutate({ patch: { status: 'closed', snoozed_until: null, needs_human: false }, system: `${myName} closed the conversation`, success: 'Conversation closed' }),
    reopen: () => run.mutate({ patch: { status: 'open', snoozed_until: null }, system: `${myName} reopened the conversation`, success: 'Conversation reopened' }),
    setPriority: (priority: Conversation['priority']) => run.mutate({ patch: { priority }, success: `Priority set to ${priority}` }),
    setTags: (tags: string[]) => run.mutate({ patch: { tags } }),
  }
}
