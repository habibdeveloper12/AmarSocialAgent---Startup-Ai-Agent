// Walks an AI sales agent flow for one inbound message.

import type { FlowEdge, FlowNode } from '../types.ts'

export type SalesNodeType =
  | 'start'
  | 'message'
  | 'question'
  | 'buttons'
  | 'condition'
  | 'ai_answer'
  | 'book_meeting'
  | 'update_crm'
  | 'tag_contact'
  | 'handoff'
  | 'wait'
  | 'end'

export interface FlowWalkResult {
  trace: FlowNode[]
  outputs: { text: string; quick_replies?: string[]; node_id: string }[]
  needsAiAnswer: boolean
  handoff: { team?: string; message?: string } | null
  tags: string[]
  properties: Record<string, string>
  answers: { question: string; answer: string }[]
  restingNodeId: string | null
}

const BOOKING = /\b(book|appointment|schedule|available|availability|time slot|come in)\b/i

function outgoing(edges: FlowEdge[], id: string) {
  return edges.filter((e) => e.source === id)
}

function evalCondition(node: FlowNode, message: string, leadScore: number): boolean {
  const { field = 'message', operator = 'contains', value = '' } = node.data ?? {}
  if (field === 'lead_score') {
    const v = Number(value)
    return operator === 'gte' ? leadScore >= v : operator === 'lte' ? leadScore <= v : leadScore === v
  }
  const text = message.toLowerCase()
  const values = String(value).toLowerCase().split(',').map((s) => s.trim()).filter(Boolean)
  if (operator === 'not_contains') return !values.some((v) => text.includes(v))
  if (operator === 'equals') return values.includes(text.trim())
  return values.some((v) => text.includes(v))
}

export function findStart(nodes: FlowNode[], edges: FlowEdge[]): FlowNode | undefined {
  return nodes.find((n) => n.type === 'start') ?? nodes.find((n) => !edges.some((e) => e.target === n.id))
}

export function walkFlow(nodes: FlowNode[], edges: FlowEdge[], prevNodeId: string | null, message: string, leadScore = 0): FlowWalkResult {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const res: FlowWalkResult = { trace: [], outputs: [], needsAiAnswer: false, handoff: null, tags: [], properties: {}, answers: [], restingNodeId: null }
  const prev = prevNodeId ? byId.get(prevNodeId) : undefined

  let nextId: string | undefined
  if (!prev) {
    nextId = findStart(nodes, edges)?.id
  } else if (prev.type === 'buttons') {
    const opts: string[] = prev.data?.options ?? []
    const idx = opts.findIndex((o) => message.toLowerCase().includes(o.toLowerCase()))
    const edge = outgoing(edges, prev.id).find((e) => e.sourceHandle === `opt-${idx}`) ?? outgoing(edges, prev.id)[0]
    nextId = edge?.target
    res.trace.push(prev)
  } else if (prev.type === 'question') {
    res.answers.push({ question: prev.data?.text ?? '', answer: message })
    if (prev.data?.property) res.properties[prev.data.property] = message
    nextId = outgoing(edges, prev.id)[0]?.target
    res.trace.push(prev)
  } else if (prev.type === 'ai_answer') {
    // Stay in AI mode unless the contact shows booking intent and a booking branch exists.
    const bookingEdge = outgoing(edges, prev.id).find((e) => byId.get(e.target)?.type === 'book_meeting')
    nextId = BOOKING.test(message) && bookingEdge ? bookingEdge.target : prev.id
  } else {
    nextId = outgoing(edges, prev.id)[0]?.target ?? findStart(nodes, edges)?.id
  }

  for (let steps = 0; nextId && steps < 25; steps++) {
    const node = byId.get(nextId)
    if (!node) break
    res.trace.push(node)
    const d = node.data ?? {}
    const follow = () => outgoing(edges, node.id)[0]?.target
    switch (node.type as SalesNodeType) {
      case 'start':
        nextId = follow()
        break
      case 'message':
        res.outputs.push({ text: d.text ?? '', node_id: node.id })
        nextId = follow()
        break
      case 'question':
        res.outputs.push({ text: d.text ?? '', node_id: node.id })
        res.restingNodeId = node.id
        return res
      case 'buttons':
        res.outputs.push({ text: d.text ?? '', quick_replies: d.options ?? [], node_id: node.id })
        res.restingNodeId = node.id
        return res
      case 'condition': {
        const ok = evalCondition(node, message, leadScore)
        const edge = outgoing(edges, node.id).find((e) => e.sourceHandle === (ok ? 'yes' : 'no'))
        nextId = edge?.target
        break
      }
      case 'ai_answer':
        res.needsAiAnswer = true
        res.restingNodeId = node.id
        return res
      case 'book_meeting':
        res.outputs.push({ text: d.text ?? `You can pick a time that suits you here: ${d.link ?? 'https://cal.amarsocial.chat/book'}`, node_id: node.id })
        nextId = follow()
        break
      case 'update_crm':
        if (d.property) res.properties[d.property] = d.value ?? ''
        nextId = follow()
        break
      case 'tag_contact':
        if (d.tag) res.tags.push(d.tag)
        nextId = follow()
        break
      case 'handoff':
        res.handoff = { team: d.team, message: d.message }
        res.restingNodeId = node.id
        return res
      case 'wait':
        nextId = follow()
        break
      case 'end':
        if (d.text) res.outputs.push({ text: d.text, node_id: node.id })
        res.restingNodeId = null
        return res
      default:
        nextId = follow()
    }
  }
  return res
}
