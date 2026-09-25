import { PenLine } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { KnowledgeItem } from '@shared/types.ts'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Field, Input, Textarea } from '@/components/ui/primitives'
import { useInvoke } from '@/data/hooks'

/** Teach the agent the right answer. Stored as a "correction" knowledge item, which outranks other sources. */
export function CorrectionDialog({ agentId, open, onOpenChange, question, answer, logId, onSaved }: { agentId: string; open: boolean; onOpenChange: (o: boolean) => void; question: string; answer: string; logId?: string; onSaved?: () => void }) {
  const [q, setQ] = useState(question)
  const [a, setA] = useState(answer)
  const correct = useInvoke<KnowledgeItem>('knowledge', { invalidate: ['knowledge_items', 'ai_logs'], success: 'Correction saved — the agent will use it from now on' })

  useEffect(() => {
    if (open) { setQ(question); setA(answer) }
  }, [open, question, answer])

  const submit = () => correct.mutate({ action: 'correct', agentId, question: q.trim(), answer: a.trim(), logId }, { onSuccess: () => { onOpenChange(false); onSaved?.() } })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Correct this answer" description="Write the answer the agent should have given. It is added to the knowledge base as a correction." size="md">
        <DialogBody>
          <Field label="When a contact asks" htmlFor="corr-q"><Input id="corr-q" value={q} onChange={(e) => setQ(e.target.value)} /></Field>
          <Field label="The agent should answer" htmlFor="corr-a"><Textarea id="corr-a" rows={5} value={a} onChange={(e) => setA(e.target.value)} autoFocus /></Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} loading={correct.isPending} disabled={!q.trim() || !a.trim()}><PenLine />Save correction</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
