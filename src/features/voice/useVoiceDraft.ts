import { useEffect, useState } from 'react'
import type { VoiceAgent } from '@shared/types.ts'
import { useUpdate } from '@/data/hooks'

/** Local editable copy of part of a voice agent, with dirty tracking and save (pairs with SaveBar). */
export function useVoiceDraft<K extends keyof VoiceAgent>(agent: VoiceAgent, keys: K[]) {
  const pick = () => Object.fromEntries(keys.map((k) => [k, structuredClone(agent[k])])) as Pick<VoiceAgent, K>
  const [draft, setDraft] = useState(pick)
  const [base, setBase] = useState(() => JSON.stringify(pick()))
  const update = useUpdate('voice_agents', { success: 'Changes saved' })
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
  const set = <P extends K>(k: P, v: VoiceAgent[P]) => setDraft((d) => ({ ...d, [k]: v }))
  const save = () => update.mutate({ id: agent.id, patch: draft as Partial<VoiceAgent> }, { onSuccess: () => setBase(JSON.stringify(draft)) })
  const discard = () => setDraft(JSON.parse(base))
  return { draft, set, dirty, save, discard, saving: update.isPending }
}
