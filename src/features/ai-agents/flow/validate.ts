import type { FlowEdge, FlowNode } from '@shared/types.ts'
import { defaultOutputs, type Catalogue, type FlowIssue } from './types'

const nameOf = (n: FlowNode, label: string) => {
  const d = n.data ?? {}
  const text = d.label || d.text || d.tag || d.goal || ''
  return text ? `${label} “${String(text).slice(0, 32)}${String(text).length > 32 ? '…' : ''}”` : label
}

/** Structural checks: missing start, unreachable steps, unconnected branches, dead ends. */
export function validateFlow(catalogue: Catalogue, nodes: FlowNode[], edges: FlowEdge[]): FlowIssue[] {
  const defs = new Map(catalogue.map((d) => [d.type, d]))
  const issues: FlowIssue[] = []
  if (!nodes.length) return [{ level: 'error', message: 'The flow is empty. Add a start step to begin.' }]

  const startDef = catalogue.find((d) => d.isStart)
  const starts = startDef ? nodes.filter((n) => n.type === startDef.type) : []
  if (startDef && starts.length === 0) issues.push({ level: 'error', message: `Missing a “${startDef.label}” step — the flow has no entry point.` })
  if (starts.length > 1) starts.slice(1).forEach((s) => issues.push({ level: 'warning', message: `Only one “${startDef!.label}” step is used. Remove the extra one.`, nodeId: s.id }))

  // Reachability from the start (or from roots when there is no start).
  const roots = starts.length ? [starts[0].id] : nodes.filter((n) => !edges.some((e) => e.target === n.id)).map((n) => n.id)
  const seen = new Set<string>(roots)
  const queue = [...roots]
  while (queue.length) {
    const id = queue.shift()!
    for (const e of edges) if (e.source === id && !seen.has(e.target)) { seen.add(e.target); queue.push(e.target) }
  }
  for (const n of nodes) {
    const def = defs.get(n.type)
    const label = def?.label ?? n.type
    if (!def) { issues.push({ level: 'warning', message: `Unknown step type “${n.type}”.`, nodeId: n.id }); continue }
    if (!seen.has(n.id)) issues.push({ level: 'warning', message: `${nameOf(n, label)} can’t be reached from the start.`, nodeId: n.id })
    const outs = defaultOutputs(def, n.data ?? {})
    const mine = edges.filter((e) => e.source === n.id)
    if (def.requireAllOutputs || def.listHandles) {
      for (const o of outs) {
        if (!mine.some((e) => (e.sourceHandle ?? null) === o.id)) {
          issues.push({ level: def.requireAllOutputs ? 'warning' : 'info', message: `${nameOf(n, label)} is missing its “${o.label ?? 'next'}” branch.`, nodeId: n.id })
        }
      }
    } else if (outs.length && !mine.length && !def.allowDeadEnd) {
      issues.push({ level: 'info', message: `${nameOf(n, label)} has no next step, so the conversation stops here.`, nodeId: n.id })
    }
  }
  return issues
}
