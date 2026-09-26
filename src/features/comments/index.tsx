// Comments & Engagement module: /comments (feed) and /comments/rules (auto-rules).

import { MessageSquarePlus, Plus } from 'lucide-react'
import { useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import type { Comment } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { PageHeader } from '@/components/common'
import { Button } from '@/components/ui/button'
import { UnderlineTabs } from '@/components/ui/form-controls'
import { Tooltip } from '@/components/ui/overlays'
import { useInvoke, useList } from '@/data/hooks'
import { DEMO_TOOLS } from '@/data/backend'
import { permissionHint } from '@/lib/permissions'
import { CommentFeed } from './Feed'
import { RulesPage } from './RulesPage'

export default function CommentsModule() {
  return (
    <Routes>
      <Route index element={<CommentsShell />} />
      <Route path="rules" element={<CommentsShell />} />
      <Route path="*" element={<Navigate to="/comments" replace />} />
    </Routes>
  )
}

function CommentsShell() {
  const { can } = useWorkspace()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const onRules = pathname.replace(/\/$/, '').endsWith('/rules')
  const [ruleOpen, setRuleOpen] = useState(false)

  const unrepliedQ = useList('comments', { order: [{ column: 'created_at', ascending: false }] }, { select: (rows) => rows.filter((c) => !c.parent_id && c.status === 'unreplied') })
  const rulesQ = useList('comment_rules', { order: [{ column: 'created_at', ascending: true }] })

  const simulate = useInvoke<Comment>('simulate', { invalidate: ['comments', 'comment_rules', 'conversations', 'messages', 'contacts'] })
  const runSimulate = () =>
    simulate.mutate(
      { kind: 'comment' },
      {
        onSuccess: (c) =>
          toast.success(`New comment from ${c.author_name}`, {
            description: c.rule_id ? `“${c.body}” — handled by an auto-rule.` : `“${c.body}”`,
          }),
      },
    )

  const canSim = DEMO_TOOLS && can('simulate.run')
  const canRules = can('comments.rules')
  const simBtn = (
    <Button variant={onRules ? 'outline' : 'soft'} disabled={!canSim} loading={simulate.isPending} onClick={runSimulate}>
      {!simulate.isPending && <MessageSquarePlus />} Simulate comment
    </Button>
  )
  const newRuleBtn = (
    <Button disabled={!canRules} onClick={() => setRuleOpen(true)}>
      <Plus /> New rule
    </Button>
  )

  const tabs = [
    { value: '/comments', label: 'Comments', count: unrepliedQ.data?.length },
    { value: '/comments/rules', label: 'Auto-rules', count: rulesQ.data?.length },
  ]

  return (
    <>
      <PageHeader
        title="Comments"
        description="Every comment across your posts and channels in one feed — reply, moderate and let auto-rules handle the repetitive ones."
        actions={
          <>
            {DEMO_TOOLS && <Tooltip content={canSim ? 'Simulate a customer commenting on one of your posts' : permissionHint('simulate.run')}>
              <span tabIndex={canSim ? undefined : 0} className="inline-flex">{simBtn}</span>
            </Tooltip>}
            {onRules && (canRules ? newRuleBtn : <Tooltip content={permissionHint('comments.rules')}><span tabIndex={0} className="inline-flex">{newRuleBtn}</span></Tooltip>)}
          </>
        }
      />
      <UnderlineTabs className="mb-6" tabs={tabs} value={onRules ? '/comments/rules' : '/comments'} onChange={(v) => navigate(v)} />
      {onRules ? (
        <RulesPage editor={{ open: ruleOpen, setOpen: setRuleOpen }} />
      ) : (
        <CommentFeed simulateButton={canSim ? <Button onClick={runSimulate} loading={simulate.isPending}>Simulate a comment</Button> : undefined} />
      )}
    </>
  )
}
