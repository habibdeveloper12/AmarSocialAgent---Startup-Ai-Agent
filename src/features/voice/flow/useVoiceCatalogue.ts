import { useMemo } from 'react'
import type { FlowNode } from '@shared/types.ts'
import { useList } from '@/data/hooks'
import { voiceCatalogue } from './voiceCatalogue'

/** Voice node catalogue with the workspace teams (plus any targets already used in the flow) as transfer targets. */
export function useVoiceCatalogue(nodes?: FlowNode[]) {
  const teams = useList('teams')
  const extra = (nodes ?? []).filter((n) => n.type === 'transfer').map((n) => String(n.data?.target ?? ''))
  const extraKey = extra.join('|')
  return useMemo(
    () => voiceCatalogue({ teams: (teams.data ?? []).map((t) => ({ value: t.id, label: t.name })), extraTargets: extraKey ? extraKey.split('|') : [] }),
    [teams.data, extraKey],
  )
}
