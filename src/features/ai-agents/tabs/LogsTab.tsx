import { ExternalLink, MessageSquareText, PenLine, Search, ThumbsDown, ThumbsUp } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { AiAgent, AiLog, KnowledgeItem } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { EmptyState, ListSkeleton, SimpleStat } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/form-controls'
import { Tooltip } from '@/components/ui/overlays'
import { Badge, Card, Input } from '@/components/ui/primitives'
import { useUpdate } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt } from '@/lib/utils'
import { CorrectionDialog } from '../CorrectionDialog'
import { ConfidenceMeter } from '../parts'

type Filter = 'all' | 'low' | 'down' | 'corrected'
const PAGE = 25

export function LogsTab({ agent, logs, loading, knowledge }: { agent: AiAgent; logs: AiLog[] | undefined; loading: boolean; knowledge: KnowledgeItem[] }) {
  const { can } = useWorkspace()
  const canRate = can('inbox.reply')
  const canTeach = can('ai.manage')
  const rate = useUpdate('ai_logs')
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [correcting, setCorrecting] = useState<AiLog | null>(null)

  const all = logs ?? []
  const threshold = agent.handoff.confidence_threshold
  const titles = useMemo(() => new Map(knowledge.map((k) => [k.id, k.title])), [knowledge])
  const term = q.trim().toLowerCase()
  const shown = all.filter((l) => {
    if (filter === 'low' && l.confidence >= threshold) return false
    if (filter === 'down' && l.rating !== 'down') return false
    if (filter === 'corrected' && !l.corrected) return false
    return !term || l.question.toLowerCase().includes(term) || l.answer.toLowerCase().includes(term)
  })
  const rated = all.filter((l) => l.rating)
  const avg = all.length ? all.reduce((s, l) => s + l.confidence, 0) / all.length : 0
  const toReview = all.filter((l) => !l.corrected && (l.rating === 'down' || l.confidence < threshold)).length

  const setRating = (l: AiLog, r: 'up' | 'down') => rate.mutate({ id: l.id, patch: { rating: l.rating === r ? null : r } })
  const gate = (ok: boolean, perm: Parameters<typeof permissionHint>[0], node: ReactNode) => (ok ? node : <Tooltip content={permissionHint(perm)}><span>{node}</span></Tooltip>)

  if (loading) return <Card className="p-5"><ListSkeleton rows={6} /></Card>
  if (!all.length) {
    return (
      <Card>
        <EmptyState icon={MessageSquareText} title="No conversations yet" description="Every question the agent answers is logged here, so you can rate answers and correct mistakes. Try it in the playground first." action={<Button variant="gradient" asChild><Link to="?tab=playground">Open the playground</Link></Button>} />
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <SimpleStat label="Answers logged" value={fmt.number(all.length)} />
        <SimpleStat label="Average confidence" value={fmt.percent(avg)} />
        <SimpleStat label="Rated helpful" value={rated.length ? fmt.percent(rated.filter((l) => l.rating === 'up').length / rated.length) : '—'} />
        <SimpleStat label="Need review" value={fmt.number(toReview)} />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="overflow-x-auto">
          <Segmented<Filter>
            value={filter}
            onChange={(v) => { setFilter(v); setLimit(PAGE) }}
            options={[
              { value: 'all', label: 'All' },
              { value: 'low', label: `Below ${Math.round(threshold * 100)}%` },
              { value: 'down', label: 'Rated unhelpful' },
              { value: 'corrected', label: 'Corrected' },
            ]}
          />
        </div>
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE) }} placeholder="Search questions and answers" className="pl-9" aria-label="Search logs" />
        </div>
      </div>

      <Card className="divide-y divide-border/70">
        {!shown.length && <EmptyState compact icon={Search} title="Nothing matches" description="Try a different filter or search term." action={<Button variant="outline" size="sm" onClick={() => { setFilter('all'); setQ('') }}>Clear filters</Button>} />}
        {shown.slice(0, limit).map((l) => {
          const low = l.confidence < threshold
          return (
            <div key={l.id} className="space-y-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{fmt.dateTime(l.created_at)}</span>
                {low && <Badge variant="warning">Low confidence</Badge>}
                {l.corrected && <Badge variant="success"><PenLine />Corrected</Badge>}
                {l.conversation_id && (
                  <Link to={`/inbox/${l.conversation_id}`} className="ml-auto inline-flex items-center gap-1 font-medium text-[#2b6cb0] hover:underline dark:text-accent">
                    Open conversation<ExternalLink className="size-3" />
                  </Link>
                )}
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-xl bg-muted/60 px-3.5 py-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Contact asked</p>
                  <p className="mt-1 text-sm">{l.question}</p>
                </div>
                <div className={cn('rounded-xl border px-3.5 py-2.5', low ? 'border-warning/40' : 'border-border/70')}>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{agent.name} answered</p>
                  <p className="mt-1 text-sm">{l.answer}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <ConfidenceMeter value={l.confidence} />
                {l.knowledge_ids.length > 0 && (
                  <p className="min-w-0 truncate text-xs text-muted-foreground">
                    Used: {l.knowledge_ids.map((id) => titles.get(id) ?? 'Deleted item').join(', ')}
                  </p>
                )}
                <div className="ml-auto flex items-center gap-1">
                  {gate(canRate, 'inbox.reply', (
                    <Button variant={l.rating === 'up' ? 'soft' : 'ghost'} size="icon-sm" disabled={!canRate} onClick={() => setRating(l, 'up')} aria-label="Helpful answer" aria-pressed={l.rating === 'up'}><ThumbsUp className={cn(l.rating === 'up' && 'text-success')} /></Button>
                  ))}
                  {gate(canRate, 'inbox.reply', (
                    <Button variant={l.rating === 'down' ? 'soft' : 'ghost'} size="icon-sm" disabled={!canRate} onClick={() => setRating(l, 'down')} aria-label="Unhelpful answer" aria-pressed={l.rating === 'down'}><ThumbsDown className={cn(l.rating === 'down' && 'text-danger')} /></Button>
                  ))}
                  {gate(canTeach, 'ai.manage', (
                    <Button variant="outline" size="sm" disabled={!canTeach} onClick={() => setCorrecting(l)}><PenLine />{l.corrected ? 'Correct again' : 'Correct'}</Button>
                  ))}
                </div>
              </div>
            </div>
          )
        })}
      </Card>
      {shown.length > limit && (
        <div className="text-center"><Button variant="outline" onClick={() => setLimit((n) => n + PAGE)}>Show more ({shown.length - limit} left)</Button></div>
      )}

      {correcting && (
        <CorrectionDialog agentId={agent.id} open={!!correcting} onOpenChange={(o) => !o && setCorrecting(null)} question={correcting.question} answer={correcting.answer} logId={correcting.id} />
      )}
    </div>
  )
}
