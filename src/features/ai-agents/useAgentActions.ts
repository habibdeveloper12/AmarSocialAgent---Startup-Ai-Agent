import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { f } from '@shared/db.ts'
import type { AiAgent } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useInsert, useUpdate } from '@/data/hooks'
import { newAgentRow, starterFlow, type AgentTemplate } from './lib'

/** Create / duplicate / delete / activate agents, keeping the agent, its flow and knowledge together. */
export function useAgentActions() {
  const { backend, workspace, workspaceId } = useWorkspace()
  const qc = useQueryClient()
  const insertAgent = useInsert('ai_agents')
  const insertFlow = useInsert('ai_flows')
  const updateAgent = useUpdate('ai_agents')
  const [busy, setBusy] = useState<string | null>(null)
  const refresh = () => ['ai_agents', 'ai_flows', 'knowledge_items', 'channels'].forEach((t) => qc.invalidateQueries({ queryKey: [t] }))

  async function create(input: { name: string; avatar: string; template: AgentTemplate; language: string; tone: number; teamId: string | null; teamName: string }) {
    setBusy('create')
    try {
      const row = newAgentRow({ ...input, businessName: workspace.name })
      const [agent] = await insertAgent.mutateAsync(row)
      const flow = starterFlow(input.template, row.greeting!, input.teamName)
      await insertFlow.mutateAsync({ agent_id: agent.id, name: 'Main flow', nodes: flow.nodes, edges: flow.edges, updated_at: new Date().toISOString() })
      toast.success(`${agent.name} created`, { description: 'Add knowledge and test it in the playground before going live.' })
      return agent
    } finally {
      setBusy(null)
    }
  }

  async function duplicate(agent: AiAgent) {
    setBusy(agent.id)
    try {
      const db = backend.db
      const { id: _id, created_at: _c, ...rest } = agent
      const [copy] = await db.insert('ai_agents', { ...rest, workspace_id: workspaceId, name: `${agent.name} (copy)`, status: 'draft', channel_ids: [], stats: { conversations: 0, resolution_rate: 0, handoff_rate: 0, csat: 0, qualified_leads: 0 } })
      const [flow] = await db.list('ai_flows', { filters: [f.eq('agent_id', agent.id)], limit: 1 })
      if (flow) await db.insert('ai_flows', { workspace_id: workspaceId, agent_id: copy.id, name: flow.name, nodes: flow.nodes, edges: flow.edges, updated_at: new Date().toISOString() })
      const items = await db.list('knowledge_items', { filters: [f.eq('agent_id', agent.id)] })
      if (items.length) {
        await db.insert('knowledge_items', items.map(({ id: _i, created_at: _ca, ...k }) => ({ ...k, agent_id: copy.id })))
      }
      refresh()
      toast.success(`Duplicated ${agent.name}`, { description: `Flow and ${items.length} knowledge items copied. The copy starts as a draft.` })
      return copy
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not duplicate the agent')
    } finally {
      setBusy(null)
    }
  }

  async function remove(agent: AiAgent) {
    setBusy(agent.id)
    try {
      const db = backend.db
      const [flows, items] = await Promise.all([db.list('ai_flows', { filters: [f.eq('agent_id', agent.id)] }), db.list('knowledge_items', { filters: [f.eq('agent_id', agent.id)] })])
      for (const fl of flows) await db.remove('ai_flows', fl.id)
      for (const k of items) await db.remove('knowledge_items', k.id)
      await db.remove('ai_agents', agent.id)
      refresh()
      toast.success(`${agent.name} deleted`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete the agent')
    } finally {
      setBusy(null)
    }
  }

  function setStatus(agent: AiAgent, status: AiAgent['status']) {
    updateAgent.mutate({ id: agent.id, patch: { status } }, { onSuccess: () => toast.success(status === 'active' ? `${agent.name} is live` : `${agent.name} paused`) })
  }

  return { create, duplicate, remove, setStatus, busy }
}
