import { AnimatePresence, motion } from 'framer-motion'
import { BookOpen, Hand, MessagesSquare, PenLine, RotateCcw, Send, ShieldCheck, Workflow } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { f } from '@shared/db.ts'
import type { AiReplyResult } from '@shared/handlers/ai.ts'
import type { AiAgent, KnowledgeItem, KnowledgeType } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { EmptyState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/overlays'
import { Badge, Card, Input } from '@/components/ui/primitives'
import { useInvoke, useList } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { cn } from '@/lib/utils'
import { CorrectionDialog } from '../CorrectionDialog'
import { FlowPreview } from '../flow'
import { useSalesCatalogue } from '../flow/useSalesCatalogue'
import { KNOWLEDGE_TYPES } from '../lib'
import { AgentAvatar, ConfidenceMeter } from '../parts'

type Msg = { id: string; role: 'user' | 'assistant'; text: string; quick_replies?: string[]; turn?: number }
type Turn = { question: string; result: AiReplyResult }

const SAMPLES = ['What are your opening hours?', 'How much does it cost?', 'Can I book for next week?', 'I want to speak to a real person']
const uid = () => Math.random().toString(36).slice(2)

export function PlaygroundTab({ agent, knowledge }: { agent: AiAgent; knowledge: KnowledgeItem[] }) {
  const { can } = useWorkspace()
  const canTest = can('inbox.reply')
  const canTeach = can('ai.manage')
  const flows = useList('ai_flows', { filters: [f.eq('agent_id', agent.id)], limit: 1 })
  const catalogue = useSalesCatalogue()
  const reply = useInvoke<AiReplyResult>('ai-reply')
  const [msgs, setMsgs] = useState<Msg[]>(() => (agent.greeting ? [{ id: uid(), role: 'assistant', text: agent.greeting }] : []))
  const [turns, setTurns] = useState<Turn[]>([])
  const [selected, setSelected] = useState<number | null>(null)
  const [prevNodeId, setPrevNodeId] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [correcting, setCorrecting] = useState<Turn | null>(null)
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [msgs.length, reply.isPending])

  const flow = flows.data?.[0]
  const active = selected ?? (turns.length ? turns.length - 1 : null)
  const turn = active != null ? turns[active] : null
  const lastQuick = [...msgs].reverse().find((m) => m.role === 'assistant')?.quick_replies

  async function send(message: string) {
    const m = message.trim()
    if (!m || reply.isPending) return
    setText('')
    const history = msgs.map((x) => ({ role: x.role, content: x.text }))
    setMsgs((xs) => [...xs, { id: uid(), role: 'user', text: m }])
    try {
      const result = await reply.mutateAsync({ agentId: agent.id, message: m, dryRun: true, prevNodeId, history })
      const index = turns.length
      setTurns((t) => [...t, { question: m, result }])
      setSelected(null)
      setPrevNodeId(result.nextNodeId)
      setMsgs((xs) => [...xs, ...result.replies.map((r) => ({ id: uid(), role: 'assistant' as const, text: r.text, quick_replies: r.quick_replies, turn: index }))])
    } catch {
      setMsgs((xs) => xs.slice(0, -1))
      setText(m)
    }
  }

  function reset() {
    setMsgs(agent.greeting ? [{ id: uid(), role: 'assistant', text: agent.greeting }] : [])
    setTurns([])
    setSelected(null)
    setPrevNodeId(null)
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <Card className="flex h-[620px] flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <AgentAvatar emoji={agent.avatar} size={34} />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">{agent.name}</div>
              <div className="text-[11px] text-muted-foreground">Test mode · nothing is sent or saved</div>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={reset} disabled={!turns.length && msgs.length <= 1}><RotateCcw />Restart</Button>
        </div>

        <div ref={scroller} className="flex-1 space-y-3 overflow-y-auto bg-muted/30 p-4" aria-live="polite">
          {!knowledge.length && (
            <p className="rounded-xl bg-warning-soft px-3 py-2 text-xs">This agent has no knowledge yet, so AI answers will be low confidence. Add FAQs or a website in the Knowledge base tab.</p>
          )}
          <AnimatePresence initial={false}>
            {msgs.map((m) => (
              <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                {m.role === 'user' ? (
                  <div className="max-w-[80%] rounded-2xl rounded-tr-md bg-primary px-3.5 py-2.5 text-sm text-primary-foreground">{m.text}</div>
                ) : (
                  <button
                    type="button"
                    onClick={() => m.turn != null && setSelected(m.turn)}
                    disabled={m.turn == null}
                    className={cn('max-w-[85%] rounded-2xl rounded-tl-md bg-surface px-3.5 py-2.5 text-left text-sm shadow-soft transition', m.turn != null && 'hover:ring-1 hover:ring-border', m.turn != null && m.turn === active && 'ring-1 ring-primary')}
                    aria-label={m.turn != null ? 'Show details for this reply' : undefined}
                  >
                    {m.text}
                  </button>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
          {reply.isPending && (
            <div className="flex w-16 items-center justify-center gap-1 rounded-2xl rounded-tl-md bg-surface px-3 py-3 shadow-soft" aria-label="Agent is typing">
              {[0, 1, 2].map((i) => <motion.span key={i} className="size-1.5 rounded-full bg-muted-foreground" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }} />)}
            </div>
          )}
        </div>

        <div className="space-y-2 border-t border-border/70 p-3">
          <div className="flex flex-wrap gap-1.5">
            {(lastQuick?.length ? lastQuick : turns.length ? [] : SAMPLES).map((s) => (
              <button key={s} type="button" onClick={() => send(s)} disabled={!canTest || reply.isPending} className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium transition hover:bg-muted disabled:opacity-50">{s}</button>
            ))}
          </div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(text) }}>
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={canTest ? 'Message the agent as a contact would…' : 'Testing requires the Agent role'} disabled={!canTest} aria-label="Test message" />
            <Tooltip content={canTest ? null : permissionHint('inbox.reply')}>
              <span><Button type="submit" size="icon" disabled={!canTest || !text.trim()} loading={reply.isPending} aria-label="Send test message"><Send /></Button></span>
            </Tooltip>
          </form>
        </div>
      </Card>

      <div className="space-y-4">
        {!turn ? (
          <Card><EmptyState compact icon={MessagesSquare} title="Send a test message" description="See which flow steps ran, which knowledge was used and how confident the agent was." /></Card>
        ) : (
          <>
            <Card className="space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Reply {active! + 1} of {turns.length}</p>
                <Tooltip content={canTeach ? null : permissionHint('ai.manage')}>
                  <span><Button variant="outline" size="sm" disabled={!canTeach} onClick={() => setCorrecting(turn)}><PenLine />Correct</Button></span>
                </Tooltip>
              </div>
              <p className="line-clamp-2 text-sm">“{turn.question}”</p>
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">Confidence</p>
                <ConfidenceMeter value={turn.result.confidence} />
              </div>
              {turn.result.handoff.handoff ? (
                <p className="flex items-start gap-2 rounded-xl bg-warning-soft px-3 py-2 text-xs"><Hand className="mt-0.5 size-3.5 shrink-0" /><span><span className="font-semibold">Handed to a human.</span> {turn.result.handoff.reason}</span></p>
              ) : (
                <p className="flex items-center gap-2 rounded-xl bg-success-soft px-3 py-2 text-xs"><ShieldCheck className="size-3.5 shrink-0" />AI kept the conversation — no handoff rule matched.</p>
              )}
            </Card>

            <Card className="p-4">
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><BookOpen className="size-4" />Knowledge used</p>
              {turn.result.knowledge.length ? (
                <ul className="space-y-2">
                  {turn.result.knowledge.map((k) => {
                    const def = KNOWLEDGE_TYPES[k.type as KnowledgeType] ?? KNOWLEDGE_TYPES.faq
                    const I = def.icon
                    return (
                      <li key={k.id} className="flex items-center gap-2.5">
                        <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-lg', def.tile)}><I className="size-3.5" /></span>
                        <span className="min-w-0 flex-1 truncate text-sm">{k.title}</span>
                        <Badge variant="muted" className="tabular-nums">{Math.round(k.similarity * 100)}% match</Badge>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">{turn.result.confidence == null ? 'Scripted flow reply — no knowledge search needed.' : 'No matching knowledge found.'}</p>
              )}
            </Card>

            <Card className="overflow-hidden">
              <p className="flex items-center gap-2 px-4 pt-4 text-sm font-semibold"><Workflow className="size-4" />Flow path</p>
              {turn.result.trace.length ? (
                <>
                  <ol className="flex flex-wrap items-center gap-1 px-4 py-2 text-xs">
                    {turn.result.trace.map((t, i) => (
                      <li key={`${t.id}-${i}`} className="flex items-center gap-1">
                        {i > 0 && <span className="text-muted-foreground" aria-hidden>→</span>}
                        <span className="rounded-md bg-muted px-1.5 py-0.5 font-medium">{t.label}</span>
                      </li>
                    ))}
                  </ol>
                  {flow && <div className="h-52 border-t border-border/70 bg-muted/30"><FlowPreview catalogue={catalogue} nodes={flow.nodes} edges={flow.edges} highlight={turn.result.trace.map((t) => t.id)} /></div>}
                </>
              ) : (
                <p className="px-4 pb-4 pt-1 text-xs text-muted-foreground">{flow ? 'No flow steps ran — the message went straight to an AI answer.' : 'This agent has no flow, so every message gets an AI answer.'}</p>
              )}
            </Card>
          </>
        )}
      </div>

      {correcting && (
        <CorrectionDialog
          agentId={agent.id}
          open={!!correcting}
          onOpenChange={(o) => !o && setCorrecting(null)}
          question={correcting.question}
          answer={correcting.result.replies[correcting.result.replies.length - 1]?.text ?? ''}
        />
      )}
    </div>
  )
}
