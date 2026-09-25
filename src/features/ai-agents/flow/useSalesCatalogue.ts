import { useMemo } from 'react'
import { useList } from '@/data/hooks'
import { salesCatalogue } from './salesCatalogue'

/** Sales node catalogue with workspace contact properties and teams filled in. */
export function useSalesCatalogue() {
  const props = useList('contact_properties')
  const teams = useList('teams')
  return useMemo(
    () => salesCatalogue({
      properties: (props.data ?? []).map((p) => ({ value: p.key, label: p.label })),
      teams: (teams.data ?? []).map((t) => ({ value: t.id, label: t.name })),
    }),
    [props.data, teams.data],
  )
}
