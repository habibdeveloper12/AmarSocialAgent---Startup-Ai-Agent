import { Handle, Position, useUpdateNodeInternals, type NodeProps } from '@xyflow/react'
import { AlertTriangle } from 'lucide-react'
import { createContext, memo, useContext, useEffect } from 'react'
import { cn } from '@/lib/utils'
import { CATEGORY_STYLE } from './styles'
import { defaultOutputs, type NodeDef } from './types'

export interface FlowCtx {
  defs: Record<string, NodeDef>
  /** Node ids to emphasise (playground trace). */
  highlight?: Set<string>
  /** Node ids with validation problems. */
  flagged?: Set<string>
  compact?: boolean
}

export const FlowContext = createContext<FlowCtx>({ defs: {} })

function FlowNodeCardImpl({ id, type, data, selected }: NodeProps) {
  const { defs, highlight, flagged, compact } = useContext(FlowContext)
  const def = defs[type as string]
  const updateInternals = useUpdateNodeInternals()
  const outputs = def ? defaultOutputs(def, data as Record<string, any>) : [{ id: null }]
  const outKey = outputs.map((o) => o.id).join('|')
  useEffect(() => {
    updateInternals(id)
  }, [id, outKey, updateInternals])

  if (!def) {
    return (
      <div className="w-[220px] rounded-xl border border-dashed border-border bg-surface p-3 text-xs text-muted-foreground">
        <Handle type="target" position={Position.Left} />
        Unknown step “{String(type)}”
        <Handle type="source" position={Position.Right} />
      </div>
    )
  }
  const s = CATEGORY_STYLE[def.category]
  const Icon = def.icon
  const summary = def.summary(data as Record<string, any>)
  const lit = highlight?.has(id)
  const dim = highlight && highlight.size > 0 && !lit
  const labelled = outputs.length > 1 || outputs.some((o) => o.label)

  return (
    <div
      className={cn(
        'group relative rounded-xl border border-border/80 bg-surface shadow-soft transition-[box-shadow,opacity,transform] duration-200',
        compact ? 'w-[200px]' : 'w-[248px]',
        selected && 'shadow-lift',
        lit && cn('ring-2 ring-offset-2 ring-offset-background', s.ring),
        dim && 'opacity-45',
      )}
    >
      <span className={cn('absolute inset-y-0 left-0 w-1 rounded-l-xl', s.stripe)} aria-hidden />
      {def.target !== false && <Handle type="target" position={Position.Left} />}
      <div className={cn('flex items-start gap-2.5 pl-4 pr-3', compact ? 'py-2' : 'py-2.5')}>
        <span className={cn('mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg text-foreground', s.tile)}>
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{def.label}</span>
            {flagged?.has(id) && <AlertTriangle className="size-3 text-[#7a5500] dark:text-[#f5cf6e]" aria-label="Has a warning" />}
          </div>
          <p className={cn('mt-0.5 text-[13px] font-medium leading-snug text-foreground', compact ? 'line-clamp-1' : 'line-clamp-2')}>{summary || <span className="text-muted-foreground">Not configured</span>}</p>
        </div>
      </div>
      {labelled && (
        <div className="space-y-1 rounded-b-xl border-t border-border/60 bg-muted/40 py-1.5 pl-4 pr-3">
          {outputs.map((o) => (
            <div key={o.id ?? 'default'} className="relative flex h-6 items-center justify-end">
              <span className="truncate rounded-md bg-surface px-1.5 py-0.5 text-[11px] font-medium text-foreground ring-1 ring-border/70">{o.label ?? 'Next'}</span>
              <Handle type="source" position={Position.Right} id={o.id ?? undefined} className="!right-[-12px]" />
            </div>
          ))}
        </div>
      )}
      {!labelled && outputs.length === 1 && <Handle type="source" position={Position.Right} id={outputs[0].id ?? undefined} />}
    </div>
  )
}

export const FlowNodeCard = memo(FlowNodeCardImpl)

/** nodeTypes map: every catalogue type renders with the same card. */
export function makeNodeTypes(defs: NodeDef[]) {
  return Object.fromEntries(defs.map((d) => [d.type, FlowNodeCard]))
}
