// Analytics & Reports: /analytics (Social), /analytics/messaging, /ai, /voice, /ads, /team.
// Shared date range + compare switch, CSV/PDF export of the active tab and scheduled email reports.

import { CalendarClock, FileDown, Printer } from 'lucide-react'
import { useState } from 'react'
import type * as React from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useWorkspace } from '@/app/session'
import { PageHeader } from '@/components/common'
import { Button } from '@/components/ui/button'
import { UnderlineTabs } from '@/components/ui/form-controls'
import { Tooltip } from '@/components/ui/overlays'
import { permissionHint } from '@/lib/permissions'
import { downloadFile } from '@/lib/utils'
import { AdsTab } from './AdsTab'
import { AiTab } from './AiTab'
import { AnalyticsProvider, useAnalytics } from './context'
import { rangeLabel, toCsv } from './lib'
import { MessagingTab } from './MessagingTab'
import { RangeControls } from './RangeControls'
import { ScheduleDialog } from './ScheduleDialog'
import { SocialTab } from './SocialTab'
import { TeamTab } from './TeamTab'
import { VoiceTab } from './VoiceTab'

const TABS = [
  { value: '/analytics', id: 'social', label: 'Social' },
  { value: '/analytics/messaging', id: 'messaging', label: 'Messaging' },
  { value: '/analytics/ai', id: 'ai', label: 'AI agents' },
  { value: '/analytics/voice', id: 'voice', label: 'Voice' },
  { value: '/analytics/ads', id: 'ads', label: 'Ads' },
  { value: '/analytics/team', id: 'team', label: 'Team' },
]

// Print only the report: hide the app chrome (sidebar, top bar) and let the report flow on the page.
const PRINT_CSS = `
@media print {
  @page { margin: 12mm; }
  body * { visibility: hidden !important; }
  #analytics-report, #analytics-report * { visibility: visible !important; }
  #analytics-report { position: absolute; inset: 0 auto auto 0; width: 100%; }
  #analytics-report .shadow-soft, #analytics-report .shadow-lift { box-shadow: none !important; }
}
`

export default function AnalyticsModule() {
  return (
    <AnalyticsProvider>
      <AnalyticsShell>
        <Routes>
          <Route index element={<SocialTab />} />
          <Route path="social" element={<Navigate to="/analytics" replace />} />
          <Route path="messaging" element={<MessagingTab />} />
          <Route path="ai" element={<AiTab />} />
          <Route path="voice" element={<VoiceTab />} />
          <Route path="ads" element={<AdsTab />} />
          <Route path="team" element={<TeamTab />} />
          <Route path="*" element={<Navigate to="/analytics" replace />} />
        </Routes>
      </AnalyticsShell>
    </AnalyticsProvider>
  )
}

function AnalyticsShell({ children }: { children: React.ReactNode }) {
  const { can, workspace } = useWorkspace()
  const { range, prev, compare, reportRef } = useAnalytics()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const current = TABS.find((t) => t.value === pathname.replace(/\/$/, '')) ?? TABS[0]
  const canExport = can('analytics.export')

  function exportCsv() {
    const r = reportRef.current
    if (!r) {
      toast.info('Still loading — try again in a moment')
      return
    }
    const lines: (string | number | null | undefined)[][] = [
      [`${workspace?.name ?? 'Workspace'} — ${r.tab} analytics`],
      ['Period', rangeLabel(range)],
      ...(compare ? [['Compared with', rangeLabel(prev)]] : []),
      [],
      compare ? ['KPI', 'This period', 'Previous period'] : ['KPI', 'This period'],
      ...r.kpis.map((k) => (compare ? [k.label, k.current, k.previous] : [k.label, k.current])),
    ]
    for (const t of r.tables) lines.push([], [t.title], t.head, ...t.rows)
    downloadFile(`analytics-${current.id}-${range.from}-to-${range.to}.csv`, '﻿' + toCsv(lines), 'text/csv;charset=utf-8')
    toast.success('CSV downloaded')
  }

  const gate = (node: React.ReactElement) => (canExport ? node : <Tooltip content={permissionHint('analytics.export')}><span tabIndex={0}>{node}</span></Tooltip>)

  return (
    <div id="analytics-report">
      <style>{PRINT_CSS}</style>
      <PageHeader
        title="Analytics"
        description="See how social, messaging, AI, voice, ads and your team are performing — and share it."
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {gate(<Button variant="outline" size="sm" disabled={!canExport} onClick={exportCsv}><FileDown /> Export CSV</Button>)}
            {gate(<Button variant="outline" size="sm" disabled={!canExport} onClick={() => window.print()}><Printer /> Export PDF</Button>)}
            {gate(<Button size="sm" disabled={!canExport} onClick={() => setScheduleOpen(true)}><CalendarClock /> Scheduled reports</Button>)}
          </div>
        }
      >
        <p className="mt-2 hidden text-sm print:block">
          <span className="font-semibold">{workspace?.name}</span> · {current.label} · {rangeLabel(range)}
          {compare && <> (compared with {rangeLabel(prev)})</>}
        </p>
      </PageHeader>
      <div className="mb-4">
        <RangeControls />
      </div>
      <UnderlineTabs className="mb-6 print:hidden" tabs={TABS} value={current.value} onChange={(v) => navigate(v)} />
      {children}
      <ScheduleDialog open={scheduleOpen} onOpenChange={setScheduleOpen} defaultTab={current.id} />
    </div>
  )
}
