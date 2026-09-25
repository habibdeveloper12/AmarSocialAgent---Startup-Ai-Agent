import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/common'
import { UnderlineTabs } from '@/components/ui/form-controls'
import { useList } from '@/data/hooks'
import { f } from '@shared/db.ts'

const SECTIONS = [
  { value: '', label: 'Overview' },
  { value: 'agents', label: 'Voice agents' },
  { value: 'calls', label: 'Call logs' },
  { value: 'live', label: 'Live calls' },
  { value: 'campaigns', label: 'Campaigns' },
  { value: 'numbers', label: 'Phone numbers' },
  { value: 'softphone', label: 'Softphone' },
] as const

/** Module header + section tabs shared by the top-level voice pages. */
export function VoiceShell({ title, description, actions, children }: { title: string; description: string; actions?: ReactNode; children: ReactNode }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const seg = pathname.replace(/^\/voice\/?/, '').split('/')[0] ?? ''
  const agents = useList('voice_agents')
  const numbers = useList('phone_numbers')
  const running = useList('call_campaigns', { filters: [f.eq('status', 'running')] })
  const counts: Record<string, number | undefined> = { agents: agents.data?.length, numbers: numbers.data?.length, campaigns: running.data?.length || undefined }

  return (
    <>
      <PageHeader title={title} description={description} actions={actions} />
      <UnderlineTabs
        className="mb-6"
        value={SECTIONS.some((s) => s.value === seg) ? seg : ''}
        onChange={(v) => navigate(v ? `/voice/${v}` : '/voice')}
        tabs={SECTIONS.map((s) => ({ value: s.value, label: s.label, count: counts[s.value] }))}
      />
      {children}
    </>
  )
}
