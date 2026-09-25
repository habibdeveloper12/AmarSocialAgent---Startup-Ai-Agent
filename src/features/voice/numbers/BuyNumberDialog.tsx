import { Check, Phone, Search } from 'lucide-react'
import { useState } from 'react'
import type { PhoneNumber } from '@shared/types.ts'
import { EmptyState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Segmented, Select } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Field, Input, Skeleton } from '@/components/ui/primitives'
import { useInvoke, useList } from '@/data/hooks'
import { cn, fmt } from '@/lib/utils'

interface Available { number: string; friendly_name: string; monthly_cost: number }

const AREAS = [
  { value: '2', label: '02 · NSW & ACT' },
  { value: '3', label: '03 · VIC & TAS' },
  { value: '7', label: '07 · QLD' },
  { value: '8', label: '08 · SA, WA & NT' },
]

export function BuyNumberDialog({ open, onOpenChange, onBought }: { open: boolean; onOpenChange: (o: boolean) => void; onBought?: (n: PhoneNumber) => void }) {
  const agents = useList('voice_agents')
  const [type, setType] = useState<PhoneNumber['type']>('local')
  const [area, setArea] = useState('2')
  const [results, setResults] = useState<Available[] | null>(null)
  const [picked, setPicked] = useState<Available | null>(null)
  const [name, setName] = useState('')
  const [agent, setAgent] = useState<string>('none')
  const search = useInvoke<Available[]>('voice')
  const buy = useInvoke<PhoneNumber>('voice', { success: (n) => `${n.number} is ready to take calls`, invalidate: ['phone_numbers'] })

  const reset = () => { setResults(null); setPicked(null); setName(''); setAgent('none') }
  const runSearch = () => {
    setPicked(null)
    search.mutate({ action: 'search-numbers', country: 'AU', type, areaCode: type === 'local' ? area : undefined }, { onSuccess: setResults })
  }
  const purchase = () => {
    if (!picked) return
    buy.mutate(
      { action: 'buy-number', number: picked.number, type, friendly_name: name.trim() || picked.friendly_name, monthly_cost: picked.monthly_cost, voice_agent_id: agent === 'none' ? null : agent },
      { onSuccess: (n) => { onOpenChange(false); reset(); onBought?.(n) } },
    )
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset() }}>
      <DialogContent title="Buy a phone number" description="Numbers are billed monthly and can be released at any time." size="lg">
        <DialogBody>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Field label="Type">
              <div><Segmented value={type} onChange={(v) => { setType(v); setResults(null); setPicked(null) }} options={[{ value: 'local', label: 'Local' }, { value: 'mobile', label: 'Mobile' }, { value: 'toll_free', label: 'Toll-free' }]} /></div>
            </Field>
            {type === 'local' && (
              <Field label="Area code" className="sm:w-48">
                <Select value={area} onValueChange={setArea} options={AREAS} aria-label="Area code" />
              </Field>
            )}
            <Button variant="outline" onClick={runSearch} loading={search.isPending} className="sm:ml-auto"><Search />Search</Button>
          </div>

          {search.isPending ? (
            <div className="grid gap-2 sm:grid-cols-2">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-14" />)}</div>
          ) : results == null ? (
            <EmptyState compact icon={Search} title="Find an available number" description="Choose a type and area, then search." action={<Button size="sm" onClick={runSearch}><Search />Search numbers</Button>} />
          ) : !results.length ? (
            <EmptyState compact icon={Phone} title="No numbers available" description="Try another area code or type." action={<Button size="sm" variant="outline" onClick={runSearch}>Search again</Button>} />
          ) : (
            <div role="radiogroup" aria-label="Available numbers" className="grid gap-2 sm:grid-cols-2">
              {results.map((r) => {
                const on = picked?.number === r.number
                return (
                  <button
                    key={r.number}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setPicked(r)}
                    className={cn('flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition focus-visible:outline-2 focus-visible:outline-ring', on ? 'border-primary bg-primary-soft' : 'border-border hover:border-muted-foreground/50')}
                  >
                    <span>
                      <span className="block text-sm font-semibold tabular-nums">{r.number}</span>
                      <span className="block text-xs text-muted-foreground">{fmt.currency(r.monthly_cost)}/month · voice & SMS</span>
                    </span>
                    {on && <Check className="size-4" aria-label="Selected" />}
                  </button>
                )
              })}
            </div>
          )}

          {picked && (
            <div className="grid gap-4 rounded-xl bg-muted/50 p-4 sm:grid-cols-2">
              <Field label="Friendly name" htmlFor="bn-name">
                <Input id="bn-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Google Ads line" />
              </Field>
              <Field label="Answered by">
                <Select value={agent} onValueChange={setAgent} options={[{ value: 'none', label: 'Assign later' }, ...(agents.data ?? []).map((a) => ({ value: a.id, label: a.name }))]} aria-label="Voice agent" />
              </Field>
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <span className="mr-auto text-xs text-muted-foreground">{picked ? `${fmt.currency(picked.monthly_cost)} per month, billed with your plan` : 'Pick a number to continue'}</span>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="gradient" disabled={!picked} loading={buy.isPending} onClick={purchase}>Buy number</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
