// Date range presets + custom range popover + "compare to previous period" switch.

import { CalendarRange, Check } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Segmented, Switch } from '@/components/ui/form-controls'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/overlays'
import { Field, Input } from '@/components/ui/primitives'
import { useAnalytics } from './context'
import { rangeLabel, rangeLength, todayIso, type DateRange } from './lib'

const PRESETS = [
  { value: '7', label: '7d' },
  { value: '14', label: '14d' },
  { value: '30', label: '30d' },
  { value: '90', label: '90d' },
]

export function RangeControls() {
  const { preset, range, prev, compare, setPreset, setCustom, setCompare } = useAnalytics()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<DateRange>(range)
  const valid = !!draft.from && !!draft.to && draft.from <= draft.to && rangeLength(draft) <= 366

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border/70 bg-surface p-3 shadow-soft sm:flex-row sm:flex-wrap sm:items-center sm:justify-between print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented<string>
          size="sm"
          value={String(preset)}
          onChange={(v) => setPreset(Number(v) as 7 | 14 | 30 | 90)}
          options={PRESETS}
        />
        <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) setDraft(range) }}>
          <PopoverTrigger asChild>
            <Button variant={preset === 'custom' ? 'soft' : 'outline'} size="sm">
              <CalendarRange /> {preset === 'custom' ? 'Custom' : 'Custom range'}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 space-y-3">
            <div className="text-sm font-semibold">Custom range</div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="From" htmlFor="an-range-from">
                <Input id="an-range-from" type="date" max={todayIso()} value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
              </Field>
              <Field label="To" htmlFor="an-range-to">
                <Input id="an-range-to" type="date" max={todayIso()} value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
              </Field>
            </div>
            {!valid && <p className="text-xs text-[#a3271e] dark:text-[#ff9b92]">Choose a start date on or before the end date, up to one year apart.</p>}
            <Button size="sm" className="w-full" disabled={!valid} onClick={() => { setCustom(draft); setOpen(false) }}>
              <Check /> Apply range
            </Button>
          </PopoverContent>
        </Popover>
        <span className="text-sm font-medium tabular-nums">{rangeLabel(range)}</span>
      </div>
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <Switch checked={compare} onCheckedChange={setCompare} aria-label="Compare to previous period" />
        <span>
          Compare to previous period
          {compare && <span className="block text-xs text-muted-foreground sm:inline sm:pl-1.5">({rangeLabel(prev)})</span>}
        </span>
      </label>
    </div>
  )
}
