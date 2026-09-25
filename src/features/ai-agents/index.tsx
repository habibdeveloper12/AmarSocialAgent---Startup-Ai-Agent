// AI Sales Agents module: /ai-agents, /ai-agents/:agentId, /ai-agents/:agentId/flow (full-bleed).

import { Navigate, Route, Routes } from 'react-router-dom'
import { AgentDetail } from './AgentDetail'
import { AgentFlowPage } from './AgentFlowPage'
import { AgentList } from './AgentList'

export default function AiAgentsModule() {
  return (
    <Routes>
      <Route index element={<AgentList />} />
      <Route path=":agentId" element={<AgentDetail />} />
      <Route path=":agentId/flow" element={<AgentFlowPage />} />
      <Route path="*" element={<Navigate to="/ai-agents" replace />} />
    </Routes>
  )
}
