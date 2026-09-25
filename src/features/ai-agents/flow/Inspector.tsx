import { ArrowRight, GripVertical, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Select, Switch } from '@/components/ui/form-controls'
import { Badge, Field, Input, Textarea } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import { CATEGORY_STYLE } from './styles'
import type { FieldDef, NodeDef } from './types'

export function NodeInspector({
  def, nodeId, data, onChange, onRemoveListItem, onDelete, disabled, incoming, outgoing,
}: {
  def: NodeDef
  nodeId: string
  data: Record<string, any>
  onChange: (patch: Record<string, any>) => void
  onRemoveListItem: (key: string, index: number) => void
  onDelete: () => void
  disabled?: boolean
  incoming: number
  outgoing: number
}) {
  const s = CATEGORY_STYLE[def.category]
  const Icon = def.icon
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border/70 p-4">
        <div className="flex items-start gap-3">
          <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl text-foreground', s.tile)}>
            <Icon className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="text-[15px] font-semibold">{def.label}</h3>
              <Badge variant="muted">{s.label}</Badge>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">{def.description}</p>
          </div>
        </div>
        <div className="mt-3 flex gap-3 text-[11px] text-muted-foreground">
          <span>ID <code className="rounded bg-muted px-1 font-mono">{nodeId}</code></span>
          <span>{incoming} in · {outgoing} out</span>
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {def.fields.length === 0 && <p className="text-sm text-muted-foreground">This step has no settings.</p>}
        {def.fields.map((f) => (
          <FieldEditor key={f.key} field={f} value={data[f.key]} disabled={disabled} onChange={(v) => onChange({ [f.key]: v })} onRemoveItem={(i) => onRemoveListItem(f.key, i)} />
        ))}
      </div>
      <div className="border-t border-border/70 p-4">
        <Button variant="outline" className="w-full text-danger hover:text-danger" onClick={onDelete} disabled={disabled}>
          <Trash2 /> Delete step
        </Button>
      </div>
    </div>
  )
}

function FieldEditor({ field, value, onChange, onRemoveItem, disabled }: { field: FieldDef; value: any; onChange: (v: any) => void; onRemoveItem: (i: number) => void; disabled?: boolean }) {
  const id = `fld-${field.key}`
  switch (field.kind) {
    case 'text':
      return (
        <Field label={field.label} hint={field.hint} htmlFor={id}>
          <Input id={id} value={value ?? ''} placeholder={field.placeholder} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
        </Field>
      )
    case 'number':
      return (
        <Field label={field.label} hint={field.hint} htmlFor={id}>
          <Input id={id} type="number" value={value ?? ''} placeholder={field.placeholder} disabled={disabled} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} />
        </Field>
      )
    case 'textarea':
      return (
        <Field label={field.label} hint={field.hint} htmlFor={id}>
          <Textarea id={id} value={value ?? ''} placeholder={field.placeholder} disabled={disabled} rows={4} onChange={(e) => onChange(e.target.value)} />
        </Field>
      )
    case 'select': {
      const opts = value && !field.options.some((o) => o.value === value) ? [...field.options, { value, label: String(value) }] : field.options
      return (
        <Field label={field.label} hint={field.hint} htmlFor={id}>
          <Select id={id} value={value ?? undefined} onValueChange={onChange} options={opts} placeholder={field.placeholder} disabled={disabled} />
        </Field>
      )
    }
    case 'switch':
      return (
        <div className="flex items-start justify-between gap-3">
          <div>
            <label htmlFor={id} className="text-[13px] font-medium">{field.label}</label>
            {field.hint && <p className="mt-0.5 text-xs text-muted-foreground">{field.hint}</p>}
          </div>
          <Switch id={id} checked={!!value} onCheckedChange={onChange} disabled={disabled} />
        </div>
      )
    case 'list':
      return <ListField field={field} value={Array.isArray(value) ? value : []} onChange={onChange} onRemoveItem={onRemoveItem} disabled={disabled} />
  }
}

function ListField({ field, value, onChange, onRemoveItem, disabled }: { field: Extract<FieldDef, { kind: 'list' }>; value: string[]; onChange: (v: string[]) => void; onRemoveItem: (i: number) => void; disabled?: boolean }) {
  const [draft, setDraft] = useState('')
  const max = field.max ?? 10
  const add = () => {
    const v = draft.trim()
    if (!v || value.length >= max) return
    onChange([...value, v])
    setDraft('')
  }
  return (
    <Field label={field.label} hint={field.hint}>
      <div className="space-y-1.5">
        {value.map((item, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <GripVertical className="size-3.5 shrink-0 text-muted-foreground/60" aria-hidden />
            <Input className="h-9" value={item} disabled={disabled} aria-label={`${field.label} ${i + 1}`} onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))} />
            <Button variant="ghost" size="icon-sm" aria-label={`Remove ${item}`} disabled={disabled || value.length <= (field.min ?? 0)} onClick={() => onRemoveItem(i)}>
              <X />
            </Button>
          </div>
        ))}
        {value.length < max && (
          <div className="flex items-center gap-1.5 pl-5">
            <Input className="h-9" value={draft} placeholder={field.placeholder ?? 'Add an option'} disabled={disabled} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} />
            <Button variant="soft" size="icon-sm" aria-label="Add option" disabled={disabled || !draft.trim()} onClick={add}>
              <Plus />
            </Button>
          </div>
        )}
      </div>
    </Field>
  )
}

export function EdgeInspector({ fromLabel, toLabel, handleLabel, onDelete, disabled }: { fromLabel: string; toLabel: string; handleLabel?: string; onDelete: () => void; disabled?: boolean }) {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border/70 p-4">
        <h3 className="text-[15px] font-semibold">Connection</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">Connections decide which step runs next. Drag from a handle to reconnect.</p>
      </div>
      <div className="space-y-3 p-4 text-sm">
        <div className="flex items-center gap-2 rounded-xl bg-muted/70 p-3">
          <span className="min-w-0 flex-1 truncate font-medium">{fromLabel}</span>
          <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate text-right font-medium">{toLabel}</span>
        </div>
        {handleLabel && <p className="text-xs text-muted-foreground">Branch: <span className="font-semibold text-foreground">{handleLabel}</span></p>}
      </div>
      <div className="mt-auto border-t border-border/70 p-4">
        <Button variant="outline" className="w-full text-danger hover:text-danger" onClick={onDelete} disabled={disabled}>
          <Trash2 /> Delete connection
        </Button>
      </div>
    </div>
  )
}
