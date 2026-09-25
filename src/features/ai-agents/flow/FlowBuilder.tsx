// Reusable visual flow builder (React Flow). Used by the AI sales agent and the voice call agent,
// each with its own node catalogue. Full-bleed: fills the viewport under the top bar.

import '@xyflow/react/dist/style.css'
import {
  Background, BackgroundVariant, Controls, MarkerType, MiniMap, Panel, ReactFlow, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow,
  type Connection, type Edge, type Node,
} from '@xyflow/react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, ArrowLeft, CheckCircle2, CircleAlert, Info, LayoutGrid, Loader2, Plus, Redo2, Save, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import type { FlowEdge, FlowNode } from '@shared/types.ts'
import { useTheme } from '@/app/theme'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger, Sheet, SheetContent, Tooltip } from '@/components/ui/overlays'
import { Badge } from '@/components/ui/primitives'
import { cn, fmt } from '@/lib/utils'
import { FlowContext, makeNodeTypes } from './FlowNodeCard'
import { EdgeInspector, NodeInspector } from './Inspector'
import { DND_MIME, Palette } from './Palette'
import { CATEGORY_FILL } from './styles'
import { defaultOutputs, type Catalogue, type FlowGraph, type NodeDef } from './types'
import { validateFlow } from './validate'

type RFNode = Node<Record<string, any>>
type RFEdge = Edge

const rid = () => Math.random().toString(36).slice(2, 7)

function outputLabel(defs: Record<string, NodeDef>, node: RFNode | FlowNode | undefined, handle: string | null | undefined) {
  if (!node) return undefined
  const def = defs[node.type as string]
  if (!def) return undefined
  return defaultOutputs(def, node.data ?? {}).find((o) => o.id === (handle ?? null))?.label
}

function toRF(defs: Record<string, NodeDef>, g: FlowGraph): { nodes: RFNode[]; edges: RFEdge[] } {
  const byId = new Map(g.nodes.map((n) => [n.id, n]))
  return {
    nodes: g.nodes.map((n) => ({ id: n.id, type: n.type, position: { ...n.position }, data: { ...(n.data ?? {}) } })),
    edges: g.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle ?? null, label: e.label ?? outputLabel(defs, byId.get(e.source), e.sourceHandle) })),
  }
}

function fromRF(nodes: RFNode[], edges: RFEdge[]): FlowGraph {
  return {
    nodes: nodes.map((n) => ({ id: n.id, type: n.type as string, position: { x: Math.round(n.position.x), y: Math.round(n.position.y) }, data: n.data })),
    edges: edges.map((e) => {
      const out: FlowEdge = { id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle ?? null }
      if (typeof e.label === 'string' && e.label) out.label = e.label
      return out
    }),
  }
}

function useMediaQuery(q: string) {
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches)
  useEffect(() => {
    const mq = window.matchMedia(q)
    const on = () => setM(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [q])
  return m
}

export interface FlowBuilderProps {
  catalogue: Catalogue
  initial: FlowGraph
  title: ReactNode
  subtitle?: ReactNode
  backTo: string
  onSave: (graph: FlowGraph) => Promise<unknown>
  canEdit: boolean
  readOnlyReason?: string
  headerActions?: (state: { dirty: boolean }) => ReactNode
  savedAt?: string | null
}

export function FlowBuilder(props: FlowBuilderProps) {
  return (
    <ReactFlowProvider>
      <BuilderInner {...props} />
    </ReactFlowProvider>
  )
}

function BuilderInner({ catalogue, initial, title, subtitle, backTo, onSave, canEdit, readOnlyReason, headerActions, savedAt }: FlowBuilderProps) {
  const navigate = useNavigate()
  const { resolved } = useTheme()
  const rf = useReactFlow<RFNode, RFEdge>()
  const wide = useMediaQuery('(min-width: 1024px)')
  const defs = useMemo(() => Object.fromEntries(catalogue.map((d) => [d.type, d])), [catalogue])
  const typeKey = catalogue.map((d) => d.type).join(',')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const nodeTypes = useMemo(() => makeNodeTypes(catalogue), [typeKey])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const init = useMemo(() => toRF(defs, initial), [])
  const [nodes, setNodes, onNodesChange] = useNodesState<RFNode>(init.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<RFEdge>(init.edges)
  const [savedSnap, setSavedSnap] = useState(() => JSON.stringify(fromRF(init.nodes, init.edges)))
  const [saving, setSaving] = useState(false)
  const [lastSaved, setLastSaved] = useState<string | null | undefined>(savedAt)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const wrapper = useRef<HTMLDivElement>(null)

  const graph = useMemo(() => fromRF(nodes, edges), [nodes, edges])
  const snap = useMemo(() => JSON.stringify(graph), [graph])
  const dirty = snap !== savedSnap
  const issues = useMemo(() => validateFlow(catalogue, graph.nodes, graph.edges), [catalogue, graph])
  const flagged = useMemo(() => new Set(issues.filter((i) => i.level !== 'info' && i.nodeId).map((i) => i.nodeId!)), [issues])
  const problemCount = issues.filter((i) => i.level !== 'info').length

  const selectedNodes = nodes.filter((n) => n.selected)
  const selectedNode = selectedNodes.length === 1 ? selectedNodes[0] : undefined
  const selectedEdge = !selectedNode ? edges.find((e) => e.selected) : undefined

  // ─── History (undo / redo) ──────────────────────────────────────────────
  const past = useRef<{ nodes: RFNode[]; edges: RFEdge[] }[]>([])
  const future = useRef<{ nodes: RFNode[]; edges: RFEdge[] }[]>([])
  const latest = useRef({ nodes, edges })
  latest.current = { nodes, edges }
  const [, force] = useState(0)
  const lastEdit = useRef<{ id: string; at: number } | null>(null)
  const pushHistory = useCallback(() => {
    past.current.push({ nodes: latest.current.nodes.map((n) => ({ ...n, selected: false })), edges: latest.current.edges.map((e) => ({ ...e, selected: false })) })
    if (past.current.length > 60) past.current.shift()
    future.current = []
    force((x) => x + 1)
  }, [])
  const undo = useCallback(() => {
    const prev = past.current.pop()
    if (!prev) return
    future.current.push({ nodes: latest.current.nodes, edges: latest.current.edges })
    setNodes(prev.nodes)
    setEdges(prev.edges)
    lastEdit.current = null
    force((x) => x + 1)
  }, [setNodes, setEdges])
  const redo = useCallback(() => {
    const next = future.current.pop()
    if (!next) return
    past.current.push({ nodes: latest.current.nodes, edges: latest.current.edges })
    setNodes(next.nodes)
    setEdges(next.edges)
    force((x) => x + 1)
  }, [setNodes, setEdges])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, [contenteditable="true"], [role="combobox"]')) return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); if (canEdit) undo() }
      if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); if (canEdit) redo() }
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); void save() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // ─── Editing ────────────────────────────────────────────────────────────
  const relabel = useCallback((nodeId: string, nodeList: RFNode[]) => {
    const node = nodeList.find((n) => n.id === nodeId)
    setEdges((es) => es.map((e) => {
      if (e.source !== nodeId) return e
      const l = outputLabel(defs, node, e.sourceHandle)
      return l !== undefined && l !== e.label ? { ...e, label: l } : e
    }))
  }, [defs, setEdges])

  const onConnect = useCallback((c: Connection) => {
    if (!canEdit || c.source === c.target) return
    pushHistory()
    const source = latest.current.nodes.find((n) => n.id === c.source)
    const label = outputLabel(defs, source, c.sourceHandle)
    setEdges((es) => {
      // One connection per output handle — the flow walker follows a single path from each handle.
      const kept = es.filter((e) => !(e.source === c.source && (e.sourceHandle ?? null) === (c.sourceHandle ?? null)))
      return [...kept, { id: `e-${c.source}-${c.target}-${c.sourceHandle ?? ''}-${rid()}`, source: c.source, target: c.target, sourceHandle: c.sourceHandle ?? null, label }]
    })
  }, [canEdit, defs, pushHistory, setEdges])

  const addNode = useCallback((type: string, at?: { x: number; y: number }) => {
    if (!canEdit) return
    const def = defs[type]
    if (!def) return
    if (def.isStart && latest.current.nodes.some((n) => n.type === type)) {
      toast.info(`The flow already has a “${def.label}” step`)
      return
    }
    pushHistory()
    const id = `${type.replace(/_/g, '-')}-${rid()}`
    const anchor = latest.current.nodes.find((n) => n.selected)
    let position = at
    let autoEdge: RFEdge | null = null
    if (!position && anchor) {
      position = { x: anchor.position.x + 310, y: anchor.position.y + (latest.current.edges.filter((e) => e.source === anchor.id).length * 110) }
      const anchorDef = defs[anchor.type as string]
      const outs = anchorDef ? defaultOutputs(anchorDef, anchor.data) : []
      const free = outs.find((o) => !latest.current.edges.some((e) => e.source === anchor.id && (e.sourceHandle ?? null) === o.id))
      if (free && def.target !== false) autoEdge = { id: `e-${anchor.id}-${id}-${free.id ?? ''}-${rid()}`, source: anchor.id, target: id, sourceHandle: free.id, label: free.label }
    }
    if (!position) {
      const r = wrapper.current?.getBoundingClientRect()
      const centre = rf.screenToFlowPosition({ x: (r?.left ?? 0) + (r?.width ?? 800) / 2, y: (r?.top ?? 0) + (r?.height ?? 600) / 2 })
      position = { x: centre.x - 124 + (Math.random() * 40 - 20), y: centre.y - 40 + (Math.random() * 40 - 20) }
    }
    const node: RFNode = { id, type, position, data: structuredClone(def.defaults), selected: true }
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), node])
    if (autoEdge) setEdges((es) => [...es.map((e) => ({ ...e, selected: false })), autoEdge!])
    setPaletteOpen(false)
  }, [canEdit, defs, pushHistory, rf, setEdges, setNodes])

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    const type = e.dataTransfer.getData(DND_MIME)
    if (!type) return
    const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })
    setNodes((ns) => ns.map((n) => ({ ...n, selected: false })))
    addNode(type, { x: p.x - 124, y: p.y - 30 })
  }, [addNode, rf, setNodes])

  const updateData = useCallback((nodeId: string, patch: Record<string, any>) => {
    const now = Date.now()
    if (!lastEdit.current || lastEdit.current.id !== nodeId || now - lastEdit.current.at > 1200) pushHistory()
    lastEdit.current = { id: nodeId, at: now }
    const next = latest.current.nodes.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n))
    setNodes(next)
    relabel(nodeId, next)
  }, [pushHistory, relabel, setNodes])

  const removeListItem = useCallback((nodeId: string, key: string, index: number) => {
    const node = latest.current.nodes.find((n) => n.id === nodeId)
    if (!node) return
    pushHistory()
    const def = defs[node.type as string]
    const list: string[] = [...(node.data[key] ?? [])]
    list.splice(index, 1)
    const next = latest.current.nodes.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, [key]: list } } : n))
    setNodes(next)
    const lh = def?.listHandles
    if (lh && lh.key === key) {
      setEdges((es) => es.flatMap((e) => {
        if (e.source !== nodeId || !e.sourceHandle?.startsWith(lh.prefix)) return [e]
        const j = Number(e.sourceHandle.slice(lh.prefix.length))
        if (j === index) return []
        return j > index ? [{ ...e, sourceHandle: `${lh.prefix}${j - 1}` }] : [e]
      }))
    }
    setTimeout(() => relabel(nodeId, next), 0)
  }, [defs, pushHistory, relabel, setEdges, setNodes])

  const focusNode = (id: string) => {
    const n = nodes.find((x) => x.id === id)
    if (!n) return
    setNodes((ns) => ns.map((x) => ({ ...x, selected: x.id === id })))
    setEdges((es) => es.map((x) => ({ ...x, selected: false })))
    rf.setCenter(n.position.x + 124, n.position.y + 40, { zoom: 1.1, duration: 500 })
  }

  const tidy = () => {
    // Snap to a clean grid without reordering — keeps the author's layout, just aligns it.
    pushHistory()
    setNodes((ns) => ns.map((n) => ({ ...n, position: { x: Math.round(n.position.x / 40) * 40, y: Math.round(n.position.y / 20) * 20 } })))
    setTimeout(() => rf.fitView({ padding: 0.2, duration: 400 }), 30)
  }

  async function save() {
    if (!canEdit || !dirty || saving) return
    const errors = issues.filter((i) => i.level === 'error')
    setSaving(true)
    try {
      await onSave(graph)
      setSavedSnap(snap)
      setLastSaved(new Date().toISOString())
      toast.success(errors.length ? 'Flow saved with problems to fix' : 'Flow saved', { description: errors.length ? errors[0].message : undefined })
    } catch {
      /* the data hook shows the error */
    } finally {
      setSaving(false)
    }
  }

  const goBack = () => {
    if (dirty && !window.confirm('You have unsaved changes. Leave without saving?')) return
    navigate(backTo)
  }

  // ─── Rendering ──────────────────────────────────────────────────────────
  const displayEdges = useMemo(
    () => edges.map((e) => ({
      ...e,
      type: 'smoothstep',
      markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: e.selected ? 'var(--brand-primary)' : 'var(--muted-foreground)' },
      style: e.selected ? { stroke: 'var(--brand-primary)', strokeWidth: 2.5 } : undefined,
      labelStyle: { fill: 'var(--foreground)', fontSize: 11, fontWeight: 600 },
      labelBgStyle: { fill: 'var(--surface)', stroke: 'var(--border)' },
      labelBgPadding: [6, 3] as [number, number],
      labelBgBorderRadius: 6,
    })),
    [edges],
  )

  const inspector = selectedNode && defs[selectedNode.type as string] ? (
    <NodeInspector
      key={selectedNode.id}
      def={defs[selectedNode.type as string]}
      nodeId={selectedNode.id}
      data={selectedNode.data}
      disabled={!canEdit}
      incoming={edges.filter((e) => e.target === selectedNode.id).length}
      outgoing={edges.filter((e) => e.source === selectedNode.id).length}
      onChange={(patch) => updateData(selectedNode.id, patch)}
      onRemoveListItem={(key, i) => removeListItem(selectedNode.id, key, i)}
      onDelete={() => rf.deleteElements({ nodes: [{ id: selectedNode.id }] })}
    />
  ) : selectedEdge ? (
    <EdgeInspector
      fromLabel={labelFor(defs, nodes.find((n) => n.id === selectedEdge.source))}
      toLabel={labelFor(defs, nodes.find((n) => n.id === selectedEdge.target))}
      handleLabel={typeof selectedEdge.label === 'string' ? selectedEdge.label : undefined}
      disabled={!canEdit}
      onDelete={() => rf.deleteElements({ edges: [{ id: selectedEdge.id }] })}
    />
  ) : null

  return (
    <FlowContext.Provider value={{ defs, flagged }}>
      <div className="flex h-[calc(100dvh-4rem)] flex-col bg-background">
        {/* Toolbar */}
        <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border/70 bg-surface px-2 sm:px-4">
          <Button variant="ghost" size="icon-sm" onClick={goBack} aria-label="Back">
            <ArrowLeft />
          </Button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-[15px] font-semibold">{title}</h1>
              <AnimatePresence mode="wait" initial={false}>
                {dirty ? (
                  <motion.span key="dirty" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
                    <Badge variant="primary"><span className="size-1.5 animate-pulse rounded-full bg-current" />Unsaved</Badge>
                  </motion.span>
                ) : (
                  <motion.span key="saved" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="hidden sm:inline-flex">
                    <Badge variant="success"><CheckCircle2 />Saved {lastSaved ? fmt.relative(lastSaved) : ''}</Badge>
                  </motion.span>
                )}
              </AnimatePresence>
              {!canEdit && <Tooltip content={readOnlyReason}><span><Badge variant="muted">View only</Badge></span></Tooltip>}
            </div>
            {subtitle && <p className="hidden truncate text-xs text-muted-foreground sm:block">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-1">
            <Tooltip content="Undo (Ctrl+Z)">
              <Button variant="ghost" size="icon-sm" onClick={undo} disabled={!canEdit || !past.current.length} aria-label="Undo"><Undo2 /></Button>
            </Tooltip>
            <Tooltip content="Redo (Ctrl+Shift+Z)">
              <Button variant="ghost" size="icon-sm" onClick={redo} disabled={!canEdit || !future.current.length} aria-label="Redo" className="hidden sm:inline-flex"><Redo2 /></Button>
            </Tooltip>
            <Tooltip content="Align to grid and fit">
              <Button variant="ghost" size="icon-sm" onClick={tidy} disabled={!canEdit || !nodes.length} aria-label="Tidy layout" className="hidden sm:inline-flex"><LayoutGrid /></Button>
            </Tooltip>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant={problemCount ? 'outline' : 'ghost'} size="sm" className={cn(problemCount && 'border-warning/60')} aria-label="Validation">
                  {problemCount ? <AlertTriangle className="text-[#7a5500] dark:text-[#f5cf6e]" /> : <CheckCircle2 className="text-[#1f6e4a] dark:text-[#7fd8ad]" />}
                  <span className="hidden md:inline">{problemCount ? `${problemCount} to fix` : 'No problems'}</span>
                  <span className="md:hidden">{problemCount || ''}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 p-0">
                <div className="border-b border-border/60 px-3 py-2.5 text-sm font-semibold">Flow check</div>
                <div className="max-h-80 overflow-y-auto p-1.5">
                  {issues.length === 0 && <p className="flex items-center gap-2 p-2 text-sm text-muted-foreground"><CheckCircle2 className="size-4 text-success" />Every step is connected and reachable.</p>}
                  {issues.map((i, idx) => (
                    <button key={idx} disabled={!i.nodeId} onClick={() => i.nodeId && focusNode(i.nodeId)} className="flex w-full items-start gap-2 rounded-lg p-2 text-left text-[13px] hover:bg-muted disabled:hover:bg-transparent">
                      {i.level === 'error' ? <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" /> : i.level === 'warning' ? <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#7a5500] dark:text-[#f5cf6e]" /> : <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
                      <span>{i.message}</span>
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
            {headerActions?.({ dirty })}
            <Tooltip content={!canEdit ? readOnlyReason : 'Save (Ctrl+S)'}>
              <span>
                <Button size="sm" onClick={save} disabled={!canEdit || !dirty} loading={saving}>
                  {!saving && <Save />}<span className="hidden sm:inline">Save</span>
                </Button>
              </span>
            </Tooltip>
          </div>
        </div>

        <div className="flex min-h-0 flex-1">
          {wide && (
            <aside className="w-64 shrink-0 border-r border-border/70 bg-surface">
              <Palette catalogue={catalogue} onAdd={(t) => addNode(t)} disabled={!canEdit} />
            </aside>
          )}
          <div ref={wrapper} className="relative min-w-0 flex-1" onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move' }} onDrop={onDrop}>
            <ReactFlow<RFNode, RFEdge>
              nodes={nodes}
              edges={displayEdges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeDragStart={() => canEdit && pushHistory()}
              onBeforeDelete={async () => { if (!canEdit) return false; pushHistory(); return true }}
              nodesDraggable={canEdit}
              nodesConnectable={canEdit}
              deleteKeyCode={canEdit ? ['Backspace', 'Delete'] : null}
              isValidConnection={(c) => c.source !== c.target}
              colorMode={resolved}
              fitView
              fitViewOptions={{ padding: 0.2, maxZoom: 1.1 }}
              minZoom={0.2}
              maxZoom={1.8}
              snapToGrid
              snapGrid={[10, 10]}
              proOptions={{ hideAttribution: true }}
            >
              <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="var(--border)" />
              <Controls showInteractive={false} position="bottom-right" />
              {wide && <MiniMap pannable zoomable position="bottom-left" nodeColor={(n) => CATEGORY_FILL[defs[n.type as string]?.category ?? 'end']} nodeBorderRadius={6} maskColor="rgba(128,128,128,0.12)" className="!rounded-xl !border !border-border/70 !shadow-soft" />}
              {!nodes.length && (
                <Panel position="top-center" className="!top-1/3">
                  <div className="rounded-2xl border border-dashed border-border bg-surface/90 px-6 py-5 text-center shadow-soft">
                    <p className="text-sm font-semibold">Start building your flow</p>
                    <p className="mt-1 text-xs text-muted-foreground">Drag a step from the palette, or click one to add it.</p>
                  </div>
                </Panel>
              )}
            </ReactFlow>
            {!wide && canEdit && (
              <Button variant="gradient" className="absolute bottom-4 left-4 z-10 shadow-lift" onClick={() => setPaletteOpen(true)}>
                <Plus /> Add step
              </Button>
            )}
            {saving && (
              <div className="pointer-events-none absolute right-4 top-4 z-10 flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-xs shadow-soft">
                <Loader2 className="size-3.5 animate-spin" /> Saving…
              </div>
            )}
          </div>
          {wide && (
            <AnimatePresence initial={false}>
              {inspector && (
                <motion.aside
                  key="inspector"
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: 320, opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="shrink-0 overflow-hidden border-l border-border/70 bg-surface"
                >
                  <div className="h-full w-80">{inspector}</div>
                </motion.aside>
              )}
            </AnimatePresence>
          )}
        </div>
      </div>

      {!wide && (
        <>
          <Sheet open={paletteOpen} onOpenChange={setPaletteOpen}>
            <SheetContent side="left" width="max-w-[300px]" title="Add a step">
              <Palette catalogue={catalogue} onAdd={(t) => addNode(t)} disabled={!canEdit} />
            </SheetContent>
          </Sheet>
          <Sheet open={!!inspector} onOpenChange={(o) => { if (!o) { setNodes((ns) => ns.map((n) => ({ ...n, selected: false }))); setEdges((es) => es.map((e) => ({ ...e, selected: false }))) } }}>
            <SheetContent title="Edit step" width="max-w-[360px]">
              {inspector}
            </SheetContent>
          </Sheet>
        </>
      )}
    </FlowContext.Provider>
  )
}

function labelFor(defs: Record<string, NodeDef>, n: RFNode | undefined) {
  if (!n) return 'Unknown'
  const def = defs[n.type as string]
  return `${def?.label ?? n.type}${def ? ` · ${def.summary(n.data).slice(0, 24)}` : ''}`
}
