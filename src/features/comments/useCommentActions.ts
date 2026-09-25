// Thin wrapper over the `comment-action` server handler (reply, DM, like, hide, delete).

import { toast } from 'sonner'
import type { Comment, Conversation } from '@shared/types.ts'
import { useInvoke } from '@/data/hooks'

export type CommentAction = 'reply' | 'hide' | 'unhide' | 'delete' | 'like' | 'unlike' | 'dm'

const SUCCESS: Partial<Record<CommentAction, string>> = {
  reply: 'Reply posted',
  hide: 'Comment hidden from the public post',
  unhide: 'Comment is visible again',
  delete: 'Comment deleted',
}

export function useCommentActions() {
  const invoke = useInvoke<Comment | Conversation, { commentId: string; action: CommentAction; text?: string }>('comment-action', {
    invalidate: ['comments', 'conversations', 'messages', 'contacts'],
  })
  return {
    pending: invoke.isPending,
    pendingAction: invoke.isPending ? invoke.variables?.action : undefined,
    pendingId: invoke.isPending ? invoke.variables?.commentId : undefined,
    run: (commentId: string, action: CommentAction, text?: string, opts?: { onSuccess?: (res: Comment | Conversation) => void }) =>
      invoke.mutate(
        { commentId, action, text },
        {
          onSuccess: (res) => {
            const msg = SUCCESS[action]
            if (msg) toast.success(msg)
            opts?.onSuccess?.(res)
          },
        },
      ),
  }
}
