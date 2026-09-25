import { Search } from 'lucide-react'
import { useState } from 'react'
import { Input } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import { CATEGORY_ORDER, CATEGORY_STYLE } from './styles'
import type { Catalogue } from './types'

export const DND_MIME = 'application/x-asc-flow-node'

export function Palette({ catalogue, onAdd, disabled }: { catalogue: Catalogue; onAdd: (type: string) => void; disabled?: boolean }) {
  const [q, setQ] = useState('')
  const term = q.trim().toLowerCase()
  const items = catalogue.filter((d) => !term || d.label.toLowerCase().includes(term) || d.description.toLowerCase().includes(term))
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border/70 p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search steps" className="h-9 pl-8" aria-label="Search steps" />
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">Drag onto the canvas, or click to add after the selected step.</p>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        {CATEGORY_ORDER.map((cat) => {
          const group = items.filter((d) => d.category === cat)
          if (!group.length) return null
          const s = CATEGORY_STYLE[cat]
          return (
            <div key={cat}>
              <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <span className={cn('size-2 rounded-full', s.stripe)} />
                {s.label}
              </div>
              <div className="space-y-1">
                {group.map((d) => {
                  const Icon = d.icon
                  return (
                    <button
                      key={d.type}
                      type="button"
                      draggable={!disabled}
                      disabled={disabled}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(DND_MIME, d.type)
                        e.dataTransfer.effectAllowed = 'move'
                      }}
                      onClick={() => onAdd(d.type)}
                      className="group flex w-full cursor-grab items-center gap-2.5 rounded-xl border border-transparent p-2 text-left transition hover:border-border hover:bg-surface hover:shadow-soft active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg text-foreground', s.tile)}>
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[13px] font-semibold leading-tight">{d.label}</span>
                        <span className="line-clamp-1 text-[11px] text-muted-foreground">{d.description}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
        {!items.length && <p className="px-1 text-sm text-muted-foreground">No steps match “{q}”.</p>}
      </div>
    </div>
  )
}
