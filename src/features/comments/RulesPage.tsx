// /comments/rules — list, create, edit, toggle and delete comment auto-rules, plus the rule tester.

import { Ban, Globe, Lock, MoreHorizontal, Pencil, Plus, Tag, Trash2, Zap } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import type { CommentRule } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { ChannelChip } from '@/components/channel'
import { EmptyState, ErrorState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/overlays'
import { Badge, Card, Skeleton } from '@/components/ui/primitives'
import { useList, useRemove, useUpdate } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt } from '@/lib/utils'
import { RULE_ACTION_META } from './lib'
import { Gated } from './parts'
import { RuleDialog } from './RuleDialog'
import { RuleTester } from './RuleTester'

const ACTION_ICON = { auto_reply: Globe, auto_dm: Lock, tag: Tag, hide: Ban } as const

export function RulesPage({ editor }: { editor: { open: boolean; setOpen: (o: boolean) => void } }) {
  const { can } = useWorkspace()
  const allowed = can('comments.rules')
  const hint = permissionHint('comments.rules')
  // Server evaluates rules in list (creation) order — show them the same way.
  const rulesQ = useList('comment_rules', { order: [{ column: 'created_at', ascending: true }] })
  const rules = useMemo(() => rulesQ.data ?? [], [rulesQ.data])
  const [editing, setEditing] = useState<CommentRule | null>(null)
  const [deleting, setDeleting] = useState<CommentRule | null>(null)
  const update = useUpdate('comment_rules')
  const remove = useRemove('comment_rules', { success: 'Auto-rule deleted' })
  const totalMatches = rules.reduce((a, r) => a + r.match_count, 0)

  const openNew = () => {
    setEditing(null)
    editor.setOpen(true)
  }

  const newBtn = (
    <Button disabled={!allowed} onClick={openNew}>
      <Plus /> Create your first rule
    </Button>
  )

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section className="min-w-0 space-y-3" aria-label="Auto-rules">
        {!rulesQ.isLoading && rules.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {rules.filter((r) => r.enabled).length} of {rules.length} rules active · {fmt.number(totalMatches)} comments handled automatically. The first matching rule wins.
          </p>
        )}
        {rulesQ.isError ? (
          <ErrorState error={rulesQ.error} onRetry={() => rulesQ.refetch()} />
        ) : rulesQ.isLoading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="space-y-3 p-5">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-6 w-1/2" />
            </Card>
          ))
        ) : rules.length === 0 ? (
          <Card>
            <EmptyState
              icon={Zap}
              title="No auto-rules yet"
              description="Reply to price questions by DM, tag leads or hide spam automatically when a comment contains certain words."
              action={<Gated allowed={allowed} hint={hint}>{newBtn}</Gated>}
            />
          </Card>
        ) : (
          rules.map((r, i) => {
            const meta = RULE_ACTION_META[r.action]
            const Icon = ACTION_ICON[r.action]
            return (
              <Card key={r.id} className={cn('p-4 sm:p-5', !r.enabled && 'bg-muted/40')}>
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 hidden size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-foreground sm:flex">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-xs tabular-nums text-muted-foreground">#{i + 1}</span>
                        <h3 className="font-semibold">{r.name}</h3>
                        <Badge variant={r.enabled ? 'success' : 'muted'}>{r.enabled ? 'Active' : 'Paused'}</Badge>
                      </div>
                      <RuleControls rule={r} allowed={allowed} hint={hint} onToggle={(v) => update.mutate({ id: r.id, patch: { enabled: v } }, { onSuccess: () => toast.success(v ? `${r.name} is active` : `${r.name} is paused`) })} onEdit={() => { setEditing(r); editor.setOpen(true) }} onDelete={() => setDeleting(r)} />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-muted-foreground">If a comment contains</span>
                      {r.keywords.map((k) => (
                        <span key={k} className="rounded-full bg-primary-soft px-2 py-0.5 font-medium">{k}</span>
                      ))}
                    </div>
                    <p className="mt-2 text-sm">
                      <span className="font-medium">{meta.label}</span>
                      {r.action === 'tag' && r.tag && <> as “{r.tag}”</>}
                      {(r.action === 'auto_reply' || r.action === 'auto_dm') && r.reply_text && <span className="text-muted-foreground">: “{r.reply_text}”</span>}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {r.channel_types.length === 0 ? <Badge variant="outline">All channels</Badge> : r.channel_types.map((t) => <ChannelChip key={t} type={t} />)}
                      <span className="ml-auto text-xs text-muted-foreground">
                        <span className="font-semibold tabular-nums text-foreground">{fmt.number(r.match_count)}</span> match{r.match_count === 1 ? '' : 'es'}
                      </span>
                    </div>
                  </div>
                </div>
              </Card>
            )
          })
        )}
      </section>

      <aside className="lg:sticky lg:top-20 lg:self-start">
        <RuleTester rules={rules} />
      </aside>

      <RuleDialog open={editor.open} onOpenChange={(o) => { editor.setOpen(o); if (!o) setEditing(null) }} rule={editing} />

      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent size="sm" title="Delete this auto-rule?" description={`“${deleting?.name}” will stop running on new comments. Comments it already handled are not changed.`}>
          <DialogBody className="text-sm text-muted-foreground">It has matched {fmt.number(deleting?.match_count ?? 0)} comments so far. Pause it instead if you might need it again.</DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="destructive" loading={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}>Delete rule</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function RuleControls({ rule, allowed, hint, onToggle, onEdit, onDelete }: { rule: CommentRule; allowed: boolean; hint: string; onToggle: (v: boolean) => void; onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="-mt-1 flex shrink-0 items-center gap-1">
      <Gated allowed={allowed} hint={hint}>
        <Switch checked={rule.enabled} disabled={!allowed} aria-label={rule.enabled ? `Pause ${rule.name}` : `Enable ${rule.name}`} onCheckedChange={onToggle} />
      </Gated>
      <Gated allowed={allowed} hint={hint}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" disabled={!allowed} aria-label={`Actions for ${rule.name}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={onEdit}><Pencil /> Edit</DropdownMenuItem>
            <DropdownMenuItem destructive onSelect={onDelete}><Trash2 /> Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Gated>
    </div>
  )
}
