import '@xyflow/react/dist/style.css'
import { Background, BackgroundVariant, MarkerType, ReactFlow, ReactFlowProvider, useReactFlow } from '@xyflow/react'
import { useEffect, useMemo } from 'react'
import type { FlowEdge, FlowNode } from '@shared/types.ts'
import { useTheme } from '@/app/theme'
import { cn } from '@/lib/utils'
import { FlowContext, makeNodeTypes } from './FlowNodeCard'
import { defaultOutputs, type Catalogue } from './types'

/** Read-only, non-interactive rendering of a flow (agent overview, playground trace). */
export function FlowPreview({ catalogue, nodes, edges, highlight, className, interactive }: { catalogue: Catalogue; nodes: FlowNode[]; edges: FlowEdge[]; highlight?: string[]; className?: string; interactive?: boolean }) {
  return (
    <ReactFlowProvider>
      <PreviewInner catalogue={catalogue} nodes={nodes} edges={edges} highlight={highlight} className={className} interactive={interactive} />
    </ReactFlowProvider>
  )
}

function PreviewInner({ catalogue, nodes, edges, highlight, className, interactive }: { catalogue: Catalogue; nodes: FlowNode[]; edges: FlowEdge[]; highlight?: string[]; className?: string; interactive?: boolean }) {
  const { resolved } = useTheme()
  const rf = useReactFlow()
  const defs = useMemo(() => Object.fromEntries(catalogue.map((d) => [d.type, d])), [catalogue])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const nodeTypes = useMemo(() => makeNodeTypes(catalogue), [catalogue.map((d) => d.type).join(',')])
  const lit = useMemo(() => new Set(highlight ?? []), [highlight])
  const rfNodes = useMemo(() => nodes.map((n) => ({ id: n.id, type: n.type, position: n.position, data: n.data, draggable: false, selectable: false, connectable: false })), [nodes])
  const rfEdges = useMemo(() => {
    const byId = new Map(nodes.map((n) => [n.id, n]))
    return edges.map((e) => {
      const on = lit.has(e.source) && lit.has(e.target)
      const src = byId.get(e.source)
      const def = src ? defs[src.type] : undefined
      const label = e.label ?? (def && src ? defaultOutputs(def, src.data).find((o) => o.id === (e.sourceHandle ?? null))?.label : undefined)
      return {
        id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle ?? null, label, type: 'smoothstep', animated: on,
        style: on ? { stroke: 'var(--brand-primary)', strokeWidth: 2.5 } : undefined,
        markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: on ? 'var(--brand-primary)' : 'var(--muted-foreground)' },
        labelStyle: { fill: 'var(--foreground)', fontSize: 10, fontWeight: 600 },
        labelBgStyle: { fill: 'var(--surface)' },
        labelBgPadding: [4, 2] as [number, number],
        labelBgBorderRadius: 4,
      }
    })
  }, [edges, nodes, lit, defs])

  useEffect(() => {
    const t = setTimeout(() => rf.fitView({ padding: 0.15, duration: 300 }), 60)
    return () => clearTimeout(t)
  }, [rf, nodes.length])

  return (
    <FlowContext.Provider value={{ defs, highlight: lit, compact: true }}>
      <div className={cn('relative h-full w-full', className)}>
        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          nodeTypes={nodeTypes}
          colorMode={resolved}
          fitView
          fitViewOptions={{ padding: 0.15 }}
          minZoom={0.1}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          panOnDrag={!!interactive}
          zoomOnScroll={!!interactive}
          zoomOnPinch={!!interactive}
          zoomOnDoubleClick={false}
          preventScrolling={!!interactive}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="var(--border)" />
        </ReactFlow>
      </div>
    </FlowContext.Provider>
  )
}
