// AI reply pipeline: flow position → vector search → prompt → LLM → confidence → handoff rules.

import { f, nowIso } from '../db.ts'
import { evaluateHandoff, type HandoffDecision } from '../handoff.ts'
import type { AiAgent, Workspace } from '../types.ts'
import type { HandlerContext } from './context.ts'
import { deliverMessage } from './deliver.ts'
import { walkFlow } from './flow.ts'

export interface AiReplyInput {
  workspaceId: string
  agentId: string
  message: string
  conversationId?: string | null
  /** Playground: previous flow node and history are supplied by the caller and nothing is written. */
  dryRun?: boolean
  prevNodeId?: string | null
  history?: { role: 'user' | 'assistant'; content: string }[]
}

export interface AiReplyResult {
  replies: { text: string; quick_replies?: string[]; node_id?: string }[]
  confidence: number | null
  knowledge: { id: string; title: string; type: string; similarity: number }[]
  trace: { id: string; type: string; label: string }[]
  handoff: HandoffDecision
  nextNodeId: string | null
}

export function buildSystemPrompt(agent: AiAgent, workspace: Workspace, knowledge: { title: string; content: string }[]): string {
  const tone = agent.tone < 35 ? 'formal and concise' : agent.tone > 65 ? 'warm, friendly and upbeat' : 'professional but friendly'
  return [
    `You are ${agent.name}, the AI sales and support assistant for ${workspace.name} (${workspace.industry}).`,
    `Personality: ${agent.personality}. Tone: ${tone}. Reply in ${agent.language}. Use Australian English spelling.`,
    agent.instructions,
    'Only answer using the knowledge below. If the answer is not covered, say you will check with the team — never invent prices, policies or availability.',
    'Keep replies under 60 words and end with a helpful next step where it makes sense.',
    '<knowledge>',
    ...knowledge.map((k) => `## ${k.title}\n${k.content}`),
    '</knowledge>',
  ].join('\n\n')
}

const nodeLabel = (t: string, d: Record<string, any>) => d?.label ?? d?.text?.slice(0, 40) ?? t

export async function generateAiReply(ctx: HandlerContext, input: AiReplyInput): Promise<AiReplyResult> {
  const { db, adapters } = ctx
  const agent = await db.get('ai_agents', input.agentId)
  if (!agent) throw new Error('AI agent not found')
  const workspace = await db.get('workspaces', input.workspaceId)
  if (!workspace) throw new Error('Workspace not found')
  const [flow] = await db.list('ai_flows', { filters: [f.eq('agent_id', agent.id)], limit: 1 })

  let prevNodeId = input.prevNodeId ?? null
  let history = input.history ?? []
  let leadScore = 0
  let contactId: string | null = null

  if (input.conversationId && !input.dryRun) {
    const conv = await db.get('conversations', input.conversationId)
    contactId = conv?.contact_id ?? null
    const recent = await db.list('messages', {
      filters: [f.eq('conversation_id', input.conversationId), f.neq('kind', 'note')],
      order: [{ column: 'created_at', ascending: false }],
      limit: 12,
    })
    const lastAi = recent.find((m) => m.sender_type === 'ai')
    prevNodeId = lastAi?.meta?.flow_node ?? null
    history = recent
      .slice(1)
      .reverse()
      .map((m) => ({ role: m.direction === 'inbound' ? ('user' as const) : ('assistant' as const), content: m.body }))
    if (contactId) leadScore = (await db.get('contacts', contactId))?.lead_score ?? 0
  }

  const walk = flow ? walkFlow(flow.nodes, flow.edges, prevNodeId, input.message, leadScore) : null
  const replies: AiReplyResult['replies'] = walk?.outputs.map((o) => ({ text: o.text, quick_replies: o.quick_replies, node_id: o.node_id })) ?? []
  let confidence: number | null = null
  let knowledge: AiReplyResult['knowledge'] = []

  const needsAi = !walk || walk.needsAiAnswer
  if (needsAi) {
    const embedding = await adapters.embeddings.embed(input.message, 'query')
    const matches = await db.matchKnowledge(agent.id, embedding, 4)
    knowledge = matches.map((m) => ({ id: m.id, title: m.title, type: m.type, similarity: Math.round(m.similarity * 100) / 100 }))
    const system = buildSystemPrompt(agent, workspace, matches)
    const out = await adapters.llm.complete({
      system,
      messages: [...history, { role: 'user', content: input.message }],
      maxTokens: 300,
      context: { knowledge: matches.map((m) => ({ title: m.title, content: m.content, similarity: m.similarity })), agentName: agent.name, tone: agent.tone },
    })
    confidence = out.confidence
    replies.push({ text: out.text, node_id: walk?.restingNodeId ?? undefined })
  }

  let handoff = evaluateHandoff(agent.handoff, {
    message: input.message,
    confidence: confidence ?? 1,
    leadScore,
    now: ctx.now(),
    businessHours: workspace.business_hours,
    timezone: workspace.timezone,
  })
  if (!handoff.handoff && walk?.handoff) handoff = { handoff: true, rule: 'keyword', reason: 'Flow reached a “Handoff to human” step' }

  if (handoff.handoff) {
    // Replace a low-confidence AI answer with the holding message; keep scripted flow output.
    const scripted = replies.filter((r) => r.node_id && walk?.outputs.some((o) => o.node_id === r.node_id))
    replies.length = 0
    replies.push(...scripted, { text: walk?.handoff?.message || agent.handoff.holding_message })
  }

  const trace = (walk?.trace ?? []).map((n) => ({ id: n.id, type: n.type, label: nodeLabel(n.type, n.data) }))
  const nextNodeId = walk?.restingNodeId ?? null

  if (input.conversationId && !input.dryRun) {
    const convId = input.conversationId
    const rows = replies.map((r, i) => ({
      workspace_id: input.workspaceId,
      conversation_id: convId,
      direction: 'outbound' as const,
      sender_type: 'ai' as const,
      sender_id: agent.id,
      kind: 'text' as const,
      body: r.text,
      attachments: [],
      status: 'sent' as const,
      created_at: new Date(ctx.now().getTime() + i * 10).toISOString(),
      meta: {
        confidence: i === replies.length - 1 ? (confidence ?? undefined) : undefined,
        knowledge_ids: i === replies.length - 1 ? knowledge.map((k) => k.id) : undefined,
        flow_node: nextNodeId ?? undefined,
        quick_replies: r.quick_replies,
      },
    }))
    if (rows.length) {
      const inserted = await db.insert('messages', rows)
      // Deliver each AI reply to the customer through the conversation's channel.
      const conv = await db.get('conversations', convId)
      if (conv) for (const m of inserted) await deliverMessage(ctx, conv, m, { body: m.body })
    }
    const last = replies[replies.length - 1]
    await db.update('conversations', convId, {
      last_message_at: nowIso(),
      last_message_preview: last?.text.slice(0, 140) ?? '',
      ...(handoff.handoff ? { needs_human: true, handled_by: 'human' as const } : {}),
    })
    await db.insert('ai_logs', {
      workspace_id: input.workspaceId,
      agent_id: agent.id,
      conversation_id: convId,
      question: input.message,
      answer: last?.text ?? '',
      confidence: confidence ?? 1,
      knowledge_ids: knowledge.map((k) => k.id),
      rating: null,
      corrected: false,
    })
    if (handoff.handoff) {
      await db.insert('handoff_events', {
        workspace_id: input.workspaceId,
        conversation_id: convId,
        agent_id: agent.id,
        reason: handoff.reason ?? 'Handoff',
        rule: handoff.rule ?? 'flow',
        confidence,
        resolved_at: null,
      })
      await db.insert('notifications', {
        workspace_id: input.workspaceId,
        user_id: null,
        type: 'handoff',
        title: 'Conversation needs a human',
        body: handoff.reason ?? 'AI handed over a conversation',
        link: `/inbox/${convId}`,
        read: false,
      })
    }
    if (contactId && walk && (walk.tags.length || Object.keys(walk.properties).length || walk.answers.length)) {
      const contact = await db.get('contacts', contactId)
      if (contact) {
        await db.update('contacts', contactId, {
          tags: [...new Set([...contact.tags, ...walk.tags])],
          custom: { ...contact.custom, ...walk.properties },
          qualification: [...contact.qualification, ...walk.answers],
          lead_score: Math.min(100, contact.lead_score + walk.answers.length * 10),
        })
      }
    }
  }

  return { replies, confidence, knowledge, trace, handoff, nextNodeId }
}

/** Short AI writing helpers for the Publisher and Comments (caption, rewrite, hashtags, translate, suggest reply). */
export async function aiWrite(ctx: HandlerContext, input: { mode: string; text: string; conversationId?: string }): Promise<{ text: string }> {
  if (input.mode === 'suggest reply' && input.conversationId) {
    const grounded = await suggestInboxReply(ctx, input.conversationId, input.text)
    if (grounded) return grounded
  }
  const out = await ctx.adapters.llm.complete({
    system: 'You are a social media copywriter for an Australian business. Use Australian English spelling. Return only the requested text.',
    messages: [{ role: 'user', content: `${input.mode}: ${input.text}` }],
    maxTokens: 400,
  })
  return { text: out.text }
}

/**
 * Inbox "Suggest reply": a draft for a human agent, grounded in the conversation history and the
 * knowledge base of the conversation's AI agent (or the workspace's first active agent).
 * Returns null when there is no agent/knowledge to ground on, so the caller falls back to plain writing.
 */
async function suggestInboxReply(ctx: HandlerContext, conversationId: string, lastText: string): Promise<{ text: string } | null> {
  const { db, adapters } = ctx
  const conv = await db.get('conversations', conversationId)
  if (!conv) return null
  const workspace = await db.get('workspaces', conv.workspace_id)
  if (!workspace) return null
  let agent = conv.ai_agent_id ? await db.get('ai_agents', conv.ai_agent_id) : null
  if (!agent) {
    const agents = await db.list('ai_agents', { filters: [f.eq('workspace_id', conv.workspace_id)], order: [{ column: 'created_at', ascending: true }], limit: 20 })
    agent = agents.find((a) => a.status === 'active') ?? agents[0] ?? null
  }
  if (!agent) return null

  const recent = await db.list('messages', {
    filters: [f.eq('conversation_id', conversationId), f.neq('kind', 'note')],
    order: [{ column: 'created_at', ascending: false }],
    limit: 12,
  })
  const history = recent
    .reverse()
    .filter((m) => m.body?.trim())
    .map((m) => ({ role: m.direction === 'inbound' ? ('user' as const) : ('assistant' as const), content: m.body }))
  // The model must answer the latest customer message, so the history has to end on a user turn.
  while (history.length && history[history.length - 1].role !== 'user') history.pop()
  if (!history.length) history.push({ role: 'user', content: lastText })
  const question = history[history.length - 1].content

  const embedding = await adapters.embeddings.embed(question, 'query')
  const matches = await db.matchKnowledge(agent.id, embedding, 4)
  const system = [
    buildSystemPrompt(agent, workspace, matches),
    `You are drafting a reply that a human team member at ${workspace.name} will review and send. Write in first person plural ("we"). Do not mention that you are an AI.`,
  ].join('\n\n')
  const out = await adapters.llm.complete({
    system,
    messages: history,
    maxTokens: 300,
    context: { knowledge: matches.map((m) => ({ title: m.title, content: m.content, similarity: m.similarity })), agentName: agent.name, tone: agent.tone },
  })
  return { text: out.text }
}
