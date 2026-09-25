import { ArrowDown, ArrowUp, CheckCircle2, CircleDashed, ListChecks, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { AiAgent, QualificationQuestion } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { EmptyState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Select, Slider } from '@/components/ui/form-controls'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Input, Progress } from '@/components/ui/primitives'
import { useList } from '@/data/hooks'
import { cn, sum } from '@/lib/utils'
import { ChipsInput } from '../parts'
import { SaveBar, useAgentDraft } from '../useDraft'

const BUILT_IN = [
  { value: 'interest', label: 'Interest' },
  { value: 'timeline', label: 'Timeline' },
  { value: 'budget', label: 'Budget' },
  { value: 'location', label: 'Location' },
  { value: 'name', label: 'Name' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
]

/** A question scores its weight when the answer contains a qualifying answer, or when any answer is given if none are listed. */
export function scoreAnswer(q: QualificationQuestion, answer: string) {
  const a = answer.trim().toLowerCase()
  if (!a) return 0
  if (!q.qualifying_answers.length) return q.weight
  return q.qualifying_answers.some((x) => a.includes(x.toLowerCase())) ? q.weight : 0
}

export function QualificationTab({ agent }: { agent: AiAgent }) {
  const { can } = useWorkspace()
  const ro = !can('ai.manage')
  const props = useList('contact_properties')
  const { draft, set, dirty, save, discard, saving } = useAgentDraft(agent, ['qualification'])
  const ql = draft.qualification
  const [answers, setAnswers] = useState<Record<string, string>>({})

  const patch = (p: Partial<AiAgent['qualification']>) => set('qualification', { ...ql, ...p })
  const setQ = (id: string, p: Partial<QualificationQuestion>) => patch({ questions: ql.questions.map((q) => (q.id === id ? { ...q, ...p } : q)) })
  const move = (i: number, d: -1 | 1) => {
    const qs = [...ql.questions]
    ;[qs[i], qs[i + d]] = [qs[i + d], qs[i]]
    patch({ questions: qs })
  }
  const addQ = () => patch({ questions: [...ql.questions, { id: `q${Date.now().toString(36)}`, question: '', property: 'interest', weight: 20, qualifying_answers: [] }] })

  const propertyOptions = [...BUILT_IN, ...(props.data ?? []).filter((p) => !BUILT_IN.some((b) => b.value === p.key)).map((p) => ({ value: p.key, label: p.label }))]
  const maxScore = sum(ql.questions, (q) => q.weight)
  const score = sum(ql.questions, (q) => scoreAnswer(q, answers[q.id] ?? ''))
  const answered = ql.questions.filter((q) => (answers[q.id] ?? '').trim()).length
  const qualified = score >= ql.qualified_threshold
  const invalid = ql.questions.some((q) => !q.question.trim())

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div><CardTitle>Qualifying questions</CardTitle><CardDescription>Asked naturally during the conversation. Answers are saved to the contact and add to their lead score.</CardDescription></div>
            <Button variant="outline" size="sm" onClick={addQ} disabled={ro}><Plus />Add question</Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {!ql.questions.length && (
              <EmptyState compact icon={ListChecks} title="No questions yet" description="Add two or three questions that tell a hot lead from a browser — timeline, budget or location work well." action={<Button size="sm" onClick={addQ} disabled={ro}><Plus />Add a question</Button>} />
            )}
            {ql.questions.map((q, i) => (
              <div key={q.id} className="rounded-xl border border-border/70 p-4">
                <div className="flex items-start gap-3">
                  <span className="mt-2 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold">{i + 1}</span>
                  <div className="min-w-0 flex-1 space-y-3">
                    <Input value={q.question} onChange={(e) => setQ(q.id, { question: e.target.value })} disabled={ro} placeholder="e.g. When are you hoping to get started?" aria-label={`Question ${i + 1}`} />
                    <div className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
                      <Field label="Save answer to">
                        <Select value={q.property} onValueChange={(v) => setQ(q.id, { property: v })} options={propertyOptions} disabled={ro} aria-label="Contact property" />
                      </Field>
                      <Field label={<span className="flex justify-between"><span>Weight</span><span className="tabular-nums text-foreground">{q.weight} pts</span></span>}>
                        <Slider className="mt-3" value={[q.weight]} min={0} max={100} step={5} onValueChange={([v]) => setQ(q.id, { weight: v })} disabled={ro} aria-label="Question weight" />
                      </Field>
                    </div>
                    <Field label="Qualifying answers" hint="Leave empty to score any answer. Otherwise the answer must contain one of these.">
                      <ChipsInput value={q.qualifying_answers} onChange={(v) => setQ(q.id, { qualifying_answers: v })} placeholder="e.g. this month, asap" disabled={ro} ariaLabel="Qualifying answers" />
                    </Field>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Button variant="ghost" size="icon-sm" onClick={() => move(i, -1)} disabled={ro || i === 0} aria-label="Move question up"><ArrowUp /></Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => move(i, 1)} disabled={ro || i === ql.questions.length - 1} aria-label="Move question down"><ArrowDown /></Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => patch({ questions: ql.questions.filter((x) => x.id !== q.id) })} disabled={ro} aria-label="Delete question"><Trash2 /></Button>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><div><CardTitle>Outcome</CardTitle><CardDescription>What happens once the questions are answered.</CardDescription></div></CardHeader>
          <CardContent className="space-y-4">
            <Field label={<span className="flex justify-between"><span>Qualified when the score reaches</span><span className="tabular-nums text-foreground">{ql.qualified_threshold} / {maxScore || 0}</span></span>}>
              <Slider className="mt-3" value={[ql.qualified_threshold]} min={0} max={Math.max(100, maxScore)} step={5} onValueChange={([v]) => patch({ qualified_threshold: v })} disabled={ro} aria-label="Qualified threshold" />
            </Field>
            {maxScore > 0 && ql.qualified_threshold > maxScore && <p className="text-xs font-medium text-danger">The threshold is higher than the maximum possible score, so no one will qualify.</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="If qualified" htmlFor="q-yes"><Input id="q-yes" value={ql.qualified_outcome} onChange={(e) => patch({ qualified_outcome: e.target.value })} disabled={ro} /></Field>
              <Field label="If not qualified" htmlFor="q-no"><Input id="q-no" value={ql.unqualified_outcome} onChange={(e) => patch({ unqualified_outcome: e.target.value })} disabled={ro} /></Field>
            </div>
          </CardContent>
        </Card>
        <SaveBar dirty={dirty} saving={saving} onSave={save} onDiscard={discard} disabled={ro || invalid} />
      </div>

      <div className="lg:sticky lg:top-24 lg:self-start">
        <Card>
          <CardHeader><div><CardTitle>Try the scoring</CardTitle><CardDescription>Type sample answers to see how a lead would score.</CardDescription></div></CardHeader>
          <CardContent className="space-y-3">
            {ql.questions.filter((q) => q.question.trim()).map((q) => {
              const pts = scoreAnswer(q, answers[q.id] ?? '')
              return (
                <Field key={q.id} label={<span className="flex justify-between gap-2"><span className="truncate">{q.question}</span><span className={cn('shrink-0 tabular-nums', pts ? 'text-success' : 'text-muted-foreground')}>+{pts}</span></span>}>
                  <Input value={answers[q.id] ?? ''} onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))} placeholder="Sample answer" aria-label={`Sample answer: ${q.question}`} />
                </Field>
              )
            })}
            <div className="rounded-xl bg-muted/60 p-3">
              <div className="flex items-baseline justify-between text-sm"><span className="font-semibold">Score</span><span className="tabular-nums"><span className="text-lg font-bold">{score}</span> / {maxScore}</span></div>
              <Progress className="mt-2" value={maxScore ? (score / maxScore) * 100 : 0} indicatorClassName={qualified ? 'bg-success' : undefined} />
              <div className="mt-3 flex items-center gap-2 text-sm">
                {qualified ? <CheckCircle2 className="size-4 text-success" /> : <CircleDashed className="size-4 text-muted-foreground" />}
                <Badge variant={qualified ? 'success' : 'muted'}>{qualified ? 'Qualified' : answered ? 'Not qualified' : 'Waiting for answers'}</Badge>
              </div>
              {answered > 0 && <p className="mt-2 text-xs text-muted-foreground">Next: {qualified ? ql.qualified_outcome : ql.unqualified_outcome}</p>}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
