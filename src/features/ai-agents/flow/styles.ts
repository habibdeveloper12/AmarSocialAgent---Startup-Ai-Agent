import type { NodeCategory } from './types'

// Category colour coding. Soft tile + solid stripe, all from theme tokens. Text on soft tiles is foreground.
export const CATEGORY_STYLE: Record<NodeCategory, { label: string; tile: string; stripe: string; ring: string }> = {
  trigger: { label: 'Trigger', tile: 'bg-success-soft', stripe: 'bg-success', ring: 'ring-success/50' },
  message: { label: 'Message', tile: 'bg-accent-soft', stripe: 'bg-accent', ring: 'ring-accent/50' },
  logic: { label: 'Logic', tile: 'bg-warning-soft', stripe: 'bg-warning', ring: 'ring-warning/50' },
  ai: { label: 'AI', tile: 'bg-chart-4/15', stripe: 'bg-chart-4', ring: 'ring-chart-4/50' },
  action: { label: 'Action', tile: 'bg-primary-soft', stripe: 'bg-primary', ring: 'ring-primary/50' },
  handoff: { label: 'Handoff', tile: 'bg-danger-soft', stripe: 'bg-danger', ring: 'ring-danger/50' },
  end: { label: 'End', tile: 'bg-muted', stripe: 'bg-muted-foreground', ring: 'ring-muted-foreground/40' },
}

export const CATEGORY_ORDER: NodeCategory[] = ['trigger', 'message', 'ai', 'logic', 'action', 'handoff', 'end']

/** SVG fills for the minimap (CSS variables resolve inside inline SVG). */
export const CATEGORY_FILL: Record<NodeCategory, string> = {
  trigger: 'var(--success)',
  message: 'var(--accent)',
  logic: 'var(--warning)',
  ai: 'var(--chart-4)',
  action: 'var(--primary)',
  handoff: 'var(--danger)',
  end: 'var(--muted-foreground)',
}
