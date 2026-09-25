import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import type { AiAgent } from '@shared/types.ts'
import { Button } from '@/components/ui/button'
import { useUpdate } from '@/data/hooks'

/** Local editable copy of part of an agent, with dirty tracking and save. */
export function useAgentDraft<K extends keyof AiAgent>(agent: AiAgent, keys: K[]) {
  const pick = () => Object.fromEntries(keys.map((k) => [k, structuredClone(agent[k])])) as Pick<AiAgent, K>
  const [draft, setDraft] = useState(pick)
  const [base, setBase] = useState(() => JSON.stringify(pick()))
  const update = useUpdate('ai_agents', { success: 'Changes saved' })
  const fresh = JSON.stringify(pick())
  // Adopt server changes when nothing is being edited.
  useEffect(() => {
    if (JSON.stringify(draft) === base && fresh !== base) {
      setDraft(pick())
      setBase(fresh)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh])
  const dirty = JSON.stringify(draft) !== base
  const set = <P extends K>(k: P, v: AiAgent[P]) => setDraft((d) => ({ ...d, [k]: v }))
  const save = () => update.mutate({ id: agent.id, patch: draft as Partial<AiAgent> }, { onSuccess: () => setBase(JSON.stringify(draft)) })
  const discard = () => setDraft(JSON.parse(base))
  return { draft, set, setDraft, dirty, save, discard, saving: update.isPending }
}

export function SaveBar({ dirty, saving, onSave, onDiscard, disabled }: { dirty: boolean; saving: boolean; onSave: () => void; onDiscard: () => void; disabled?: boolean }) {
  return (
    <AnimatePresence>
      {dirty && (
        <motion.div
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 24, opacity: 0 }}
          className="glass sticky bottom-4 z-20 mx-auto mt-6 flex max-w-xl items-center justify-between gap-3 rounded-2xl border border-border/70 px-4 py-3 shadow-lift"
        >
          <span className="flex items-center gap-2 text-sm font-medium"><span className="size-2 animate-pulse rounded-full bg-primary" />Unsaved changes</span>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={onDiscard} disabled={saving}>Discard</Button>
            <Button size="sm" onClick={onSave} loading={saving} disabled={disabled}>Save changes</Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
