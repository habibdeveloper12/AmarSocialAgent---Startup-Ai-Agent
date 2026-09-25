// Inline reply box under a comment: public reply or private DM, with an AI suggested reply.

import { Globe, Lock, Send, Sparkles, WandSparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { CHANNELS, channelSupports, unsupportedReason } from '@shared/channels.ts'
import type { Comment, Conversation } from '@shared/types.ts'
import { CapabilityGate } from '@/components/channel'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/form-controls'
import { Textarea } from '@/components/ui/primitives'
import { useInvoke } from '@/data/hooks'
import { cn } from '@/lib/utils'
import type { useCommentActions } from './useCommentActions'

export type ReplyMode = 'public' | 'dm'

export function ReplyComposer({
  comment, initialMode = 'public', initialText = '', actions, onDone, onCancel,
}: {
  comment: Comment
  initialMode?: ReplyMode
  initialText?: string
  actions: ReturnType<typeof useCommentActions>
  onDone: () => void
  onCancel: () => void
}) {
  const navigate = useNavigate()
  const canPublic = channelSupports(comment.channel_type, 'can_reply_comments')
  const canDm = channelSupports(comment.channel_type, 'can_send_dms')
  const [mode, setMode] = useState<ReplyMode>(() => (initialMode === 'dm' && canDm) || !canPublic ? 'dm' : 'public')
  const [text, setText] = useState(initialText)
  const [suggestion, setSuggestion] = useState<string | null>(comment.ai_suggestion)
  const ref = useRef<HTMLTextAreaElement>(null)
  const generate = useInvoke<{ text: string }>('ai-write')

  useEffect(() => {
    ref.current?.focus()
  }, [])

  const insert = (s: string) => {
    setText(s)
    requestAnimationFrame(() => ref.current?.focus())
  }

  const regenerate = () =>
    generate.mutate(
      { mode: 'suggest reply', text: comment.body },
      { onSuccess: (r) => setSuggestion(r.text) },
    )

  const blocked = mode === 'public' ? !canPublic : !canDm
  const submit = () => {
    const body = text.trim()
    if (!body || blocked) return
    if (mode === 'public') {
      actions.run(comment.id, 'reply', body, { onSuccess: onDone })
    } else {
      actions.run(comment.id, 'dm', body, {
        onSuccess: (res) => {
          onDone()
          const conv = res as Conversation
          toast.success(`Private message sent to ${comment.author_name}`, {
            description: 'A conversation was opened in the inbox.',
            action: conv?.id ? { label: 'Open', onClick: () => navigate(`/inbox/${conv.id}`) } : undefined,
          })
        },
      })
    }
  }

  const sending = actions.pendingAction === 'reply' || actions.pendingAction === 'dm'

  return (
    <div className="mt-3 rounded-xl border border-border bg-background/60 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <Segmented<ReplyMode>
          size="sm"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'public', label: 'Public reply', icon: <Globe /> },
            { value: 'dm', label: 'Private DM', icon: <Lock /> },
          ]}
        />
        {blocked && <span className="text-xs text-muted-foreground">{unsupportedReason(comment.channel_type, mode === 'public' ? 'can_reply_comments' : 'can_send_dms')}</span>}
      </div>

      {suggestion && (
        <div className="mb-2 flex flex-col gap-2 rounded-lg bg-accent-soft/70 px-3 py-2 sm:flex-row sm:items-center">
          <Sparkles className="hidden size-4 shrink-0 text-foreground sm:block" aria-hidden />
          <p className="min-w-0 flex-1 text-[13px]">
            <span className="font-semibold">AI suggestion: </span>
            {suggestion}
          </p>
          <div className="flex shrink-0 gap-1.5">
            <Button size="sm" variant="outline" onClick={() => insert(suggestion)}>Insert</Button>
            <Button size="icon-sm" variant="ghost" aria-label="Generate a different suggestion" loading={generate.isPending} onClick={regenerate}>
              {!generate.isPending && <WandSparkles />}
            </Button>
          </div>
        </div>
      )}

      <Textarea
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        maxLength={CHANNELS[comment.channel_type].charLimit ?? undefined}
        placeholder={mode === 'public' ? `Reply publicly to ${comment.author_name}…` : `Message ${comment.author_name} privately…`}
        aria-label={mode === 'public' ? 'Public reply' : 'Private message'}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit()
          if (e.key === 'Escape') onCancel()
        }}
        className="min-h-[72px] resize-y bg-surface"
      />

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {!suggestion ? (
          <Button size="sm" variant="ghost" loading={generate.isPending} onClick={regenerate}>
            {!generate.isPending && <Sparkles />} Suggest a reply
          </Button>
        ) : (
          <span className={cn('text-xs text-muted-foreground', mode === 'dm' && 'hidden sm:inline')}>
            {mode === 'dm' ? 'Opens a conversation in the inbox.' : 'Ctrl + Enter to send'}
          </span>
        )}
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
          <CapabilityGate channel={comment.channel_type} capability={mode === 'public' ? 'can_reply_comments' : 'can_send_dms'}>
            <Button size="sm" disabled={!text.trim() || blocked} loading={sending} onClick={submit}>
              {!sending && <Send />} {mode === 'public' ? 'Reply' : 'Send DM'}
            </Button>
          </CapabilityGate>
        </div>
      </div>
    </div>
  )
}
