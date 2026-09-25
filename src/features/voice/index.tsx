// AI Voice Call Agent module. Routes (mounted at /voice/*):
//   /voice                      overview (KPIs + charts)
//   /voice/agents               voice agents list
//   /voice/agents/:agentId      agent detail (voice, knowledge & use cases, flow, calls)
//   /voice/agents/:agentId/flow call flow builder (full-bleed)
//   /voice/calls[/:callId]      call logs + detail sheet
//   /voice/live                 live call monitoring (simulated)
//   /voice/campaigns            outbound campaigns
//   /voice/numbers              phone numbers + routing
//   /voice/softphone            browser softphone

import { Navigate, Route, Routes } from 'react-router-dom'
import { VoiceAgentDetail } from './agents/VoiceAgentDetail'
import { VoiceAgentList } from './agents/VoiceAgentList'
import { VoiceFlowPage } from './agents/VoiceFlowPage'
import { CallLogs } from './calls/CallLogs'
import { CampaignsPage } from './campaigns/CampaignsPage'
import { LiveMonitor } from './live/LiveMonitor'
import { NumbersPage } from './numbers/NumbersPage'
import { Overview } from './overview/Overview'
import { Softphone } from './softphone/Softphone'

export default function VoiceModule() {
  return (
    <Routes>
      <Route index element={<Overview />} />
      <Route path="agents" element={<VoiceAgentList />} />
      <Route path="agents/:agentId" element={<VoiceAgentDetail />} />
      <Route path="agents/:agentId/flow" element={<VoiceFlowPage />} />
      <Route path="calls" element={<CallLogs />} />
      <Route path="calls/:callId" element={<CallLogs />} />
      <Route path="live" element={<LiveMonitor />} />
      <Route path="campaigns" element={<CampaignsPage />} />
      <Route path="numbers" element={<NumbersPage />} />
      <Route path="softphone" element={<Softphone />} />
      <Route path="*" element={<Navigate to="/voice" replace />} />
    </Routes>
  )
}
