// Node catalogue contract for the reusable flow builder. A catalogue describes every node type a
// builder offers: its look (icon, category colour), handles, summary line and inspector fields.
// The AI sales agent and the voice call agent each provide their own catalogue.

import type { LucideIcon } from 'lucide-react'
import type { FlowEdge, FlowNode } from '@shared/types.ts'

export type NodeCategory = 'trigger' | 'message' | 'logic' | 'ai' | 'action' | 'handoff' | 'end'

export interface SelectOpt {
  value: string
  label: string
}

interface FieldBase {
  key: string
  label: string
  hint?: string
}

export type FieldDef =
  | (FieldBase & { kind: 'text' | 'textarea' | 'number'; placeholder?: string })
  | (FieldBase & { kind: 'select'; options: SelectOpt[]; placeholder?: string })
  | (FieldBase & { kind: 'list'; placeholder?: string; max?: number; min?: number })
  | (FieldBase & { kind: 'switch' })

export interface NodeOutput {
  /** Source handle id. null = the default handle. */
  id: string | null
  label?: string
}

export interface NodeDef {
  type: string
  label: string
  description: string
  category: NodeCategory
  icon: LucideIcon
  defaults: Record<string, any>
  /** Accepts incoming connections (default true). */
  target?: boolean
  /** Outgoing handles. Omit for a single default handle; [] for a terminal step. */
  outputs?: (data: Record<string, any>) => NodeOutput[]
  /** One-line human summary of the configuration, shown on the node card. */
  summary: (data: Record<string, any>) => string
  fields: FieldDef[]
  /** Entry point of the flow (validation requires exactly one). */
  isStart?: boolean
  /** Every output must be connected (e.g. condition yes/no). */
  requireAllOutputs?: boolean
  /** A step that can legitimately wait without a next step (e.g. AI answer). */
  allowDeadEnd?: boolean
  /** A list field whose items each own a handle `${prefix}${index}` (e.g. quick-reply options). */
  listHandles?: { key: string; prefix: string }
}

export type Catalogue = NodeDef[]

export interface FlowGraph {
  nodes: FlowNode[]
  edges: FlowEdge[]
}

export interface FlowIssue {
  level: 'error' | 'warning' | 'info'
  message: string
  nodeId?: string
}

export const defaultOutputs = (def: NodeDef, data: Record<string, any>): NodeOutput[] => (def.outputs ? def.outputs(data) : [{ id: null }])
