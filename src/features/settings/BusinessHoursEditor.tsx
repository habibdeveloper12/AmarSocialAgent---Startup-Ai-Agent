import { Copy } from 'lucide-react'
import type { BusinessHours } from '@shared/types.ts'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/form-controls'
import { Input } from '@/components/ui/primitives'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
// Display Monday first (Australian convention).
const ORDER = [1, 2, 3, 4, 5, 6, 0]

export function normaliseHours(h: BusinessHours | null | undefined, tz: string): BusinessHours {
  const days = ORDER.map((day) => h?.days.find((d) => d.day === day) ?? { day, open: day > 0 && day < 6, start: '09:00', end: '17:00' })
  return { timezone: h?.timezone ?? tz, days }
}

export function BusinessHoursEditor({ value, onChange, disabled }: { value: BusinessHours; onChange: (v: BusinessHours) => void; disabled?: boolean }) {
  const setDay = (day: number, patch: Partial<BusinessHours['days'][number]>) =>
    onChange({ ...value, days: value.days.map((d) => (d.day === day ? { ...d, ...patch } : d)) })
  const copyMonday = () => {
    const mon = value.days.find((d) => d.day === 1)
    if (!mon) return
    onChange({ ...value, days: value.days.map((d) => (d.day > 0 && d.day < 6 ? { ...d, open: mon.open, start: mon.start, end: mon.end } : d)) })
  }

  return (
    <div className="space-y-2">
      <div className="divide-y divide-border/70 rounded-xl border border-border">
        {ORDER.map((dayNum) => {
          const d = value.days.find((x) => x.day === dayNum)!
          const invalid = d.open && d.end <= d.start
          return (
            <div key={d.day} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
              <Switch checked={d.open} onCheckedChange={(v) => setDay(d.day, { open: v })} aria-label={`${DAYS[d.day]} open`} disabled={disabled} />
              <span className="w-24 text-sm font-medium">{DAYS[d.day]}</span>
              {d.open ? (
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <Input type="time" value={d.start} onChange={(e) => setDay(d.day, { start: e.target.value })} className="h-9 w-32 min-w-0 px-2" aria-label={`${DAYS[d.day]} opens`} disabled={disabled} />
                  <span className="text-xs text-muted-foreground">to</span>
                  <Input type="time" value={d.end} onChange={(e) => setDay(d.day, { end: e.target.value })} className="h-9 w-32 min-w-0 px-2" aria-label={`${DAYS[d.day]} closes`} disabled={disabled} aria-invalid={invalid} />
                  {invalid && <span className="text-xs font-medium text-danger">Closing time must be after opening</span>}
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">Closed</span>
              )}
            </div>
          )
        })}
      </div>
      <Button type="button" variant="ghost" size="sm" onClick={copyMonday} disabled={disabled}>
        <Copy /> Copy Monday to all weekdays
      </Button>
    </div>
  )
}

export function hoursValid(h: BusinessHours) {
  return h.days.every((d) => !d.open || d.end > d.start)
}
