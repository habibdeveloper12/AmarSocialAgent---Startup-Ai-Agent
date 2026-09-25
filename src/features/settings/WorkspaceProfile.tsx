import { ImagePlus, Trash2 } from 'lucide-react'
import { useRef } from 'react'
import { toast } from 'sonner'
import type { BusinessHours, Workspace } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useUpdate } from '@/data/hooks'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/form-controls'
import { Field, Input } from '@/components/ui/primitives'
import { permissionHint } from '@/lib/permissions'
import { fmt } from '@/lib/utils'
import { BusinessHoursEditor, hoursValid, normaliseHours } from './BusinessHoursEditor'
import { Gate, HEX_RE, SaveBar, SectionCard, SWATCHES, readImageFile, useDraft } from './shared'

const INDUSTRIES = ['Dental', 'Solar & electrical', 'Real estate', 'Health & wellness', 'Hospitality', 'Retail', 'Professional services', 'Trades', 'Education', 'Automotive', 'Beauty', 'Fitness', 'Other']

export const TIMEZONES = [
  'Australia/Sydney', 'Australia/Melbourne', 'Australia/Brisbane', 'Australia/Adelaide', 'Australia/Darwin', 'Australia/Perth', 'Australia/Hobart',
  'Pacific/Auckland', 'Asia/Singapore', 'Asia/Dhaka', 'Asia/Kolkata', 'Asia/Tokyo', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'UTC',
]
const CURRENCIES = [
  { value: 'AUD', label: 'AUD — Australian dollar' },
  { value: 'NZD', label: 'NZD — New Zealand dollar' },
  { value: 'USD', label: 'USD — US dollar' },
  { value: 'GBP', label: 'GBP — British pound' },
  { value: 'EUR', label: 'EUR — Euro' },
  { value: 'SGD', label: 'SGD — Singapore dollar' },
  { value: 'CAD', label: 'CAD — Canadian dollar' },
]

type Form = Pick<Workspace, 'name' | 'industry' | 'logo_url' | 'brand_colour' | 'timezone' | 'currency'> & { business_hours: BusinessHours }

export function WorkspaceProfile() {
  const { workspace, can } = useWorkspace()
  const allowed = can('settings.manage')
  const source: Form = {
    name: workspace.name,
    industry: workspace.industry,
    logo_url: workspace.logo_url,
    brand_colour: workspace.brand_colour,
    timezone: workspace.timezone,
    currency: workspace.currency,
    business_hours: normaliseHours(workspace.business_hours, workspace.timezone),
  }
  const { draft, patch, dirty, markSaved, discard } = useDraft(source)
  const update = useUpdate('workspaces', { success: 'Workspace settings saved' })
  const fileRef = useRef<HTMLInputElement>(null)
  if (!draft) return null

  const industryOptions = [...new Set([...INDUSTRIES, draft.industry].filter(Boolean))].map((i) => ({ value: i, label: i[0].toUpperCase() + i.slice(1) }))
  const tzOptions = [...new Set([...TIMEZONES, draft.timezone])].map((t) => ({ value: t, label: t.replace(/_/g, ' ') }))
  const colourValid = HEX_RE.test(draft.brand_colour)
  const valid = draft.name.trim().length > 1 && colourValid && hoursValid(draft.business_hours)

  const onFile = async (file: File | undefined) => {
    if (!file) return
    try {
      patch({ logo_url: await readImageFile(file) })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not use that image')
    }
  }

  const save = () =>
    update.mutate(
      { id: workspace.id, patch: { ...draft, name: draft.name.trim(), business_hours: { ...draft.business_hours, timezone: draft.timezone } } },
      { onSuccess: markSaved },
    )

  return (
    <fieldset disabled={!allowed} className="min-w-0 space-y-6">
      {!allowed && (
        <p className="rounded-xl border border-border bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
          You can view these settings. {permissionHint('settings.manage')} to make changes.
        </p>
      )}
      <SectionCard title="Workspace profile" description="How your business appears to your team and in customer-facing messages.">
        <div className="grid gap-5 md:grid-cols-[auto_1fr]">
          <div className="space-y-2">
            <div className="text-[13px] font-medium">Logo</div>
            <div className="flex size-28 items-center justify-center overflow-hidden rounded-2xl border border-dashed border-border bg-muted/50">
              {draft.logo_url ? (
                <img src={draft.logo_url} alt={`${draft.name} logo preview`} className="size-full object-contain" />
              ) : (
                <span className="flex size-16 items-center justify-center rounded-2xl text-2xl font-bold text-dark" style={{ background: colourValid ? draft.brand_colour : undefined }}>
                  {draft.name.slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/*" className="sr-only" aria-label="Upload logo" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />
            <div className="flex gap-1.5">
              <Gate allowed={allowed} hint={permissionHint('settings.manage')}>
                <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={!allowed}><ImagePlus /> Upload</Button>
              </Gate>
              {draft.logo_url && (
                <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove logo" onClick={() => patch({ logo_url: null })} disabled={!allowed}><Trash2 /></Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">PNG, JPG or SVG, up to 1 MB.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Workspace name" htmlFor="ws-name" className="sm:col-span-2">
              <Input id="ws-name" value={draft.name} onChange={(e) => patch({ name: e.target.value })} aria-invalid={draft.name.trim().length < 2} />
            </Field>
            <Field label="Industry" htmlFor="ws-industry">
              <Select id="ws-industry" value={draft.industry} onValueChange={(v) => patch({ industry: v })} options={industryOptions} disabled={!allowed} aria-label="Industry" />
            </Field>
            <Field label="Brand colour" htmlFor="ws-colour" hint={colourValid ? 'Used for your logo tile, widgets and reports.' : 'Enter a hex colour such as #F57722.'}>
              <div className="flex items-center gap-2">
                <input type="color" value={colourValid ? draft.brand_colour : '#F57722'} onChange={(e) => patch({ brand_colour: e.target.value })} aria-label="Pick brand colour" className="h-10 w-12 cursor-pointer rounded-[10px] border border-input bg-surface p-1 disabled:cursor-not-allowed" />
                <Input id="ws-colour" value={draft.brand_colour} onChange={(e) => patch({ brand_colour: e.target.value })} aria-invalid={!colourValid} className="font-mono uppercase" maxLength={7} />
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {SWATCHES.slice(0, 6).map((s) => (
                  <button key={s.value} type="button" aria-label={`Use ${s.label}`} title={s.label} onClick={() => patch({ brand_colour: s.value })} className="size-6 rounded-full ring-1 ring-border transition hover:scale-110 focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50" style={{ background: s.value }} />
                ))}
              </div>
            </Field>
            <Field label="Time zone" htmlFor="ws-tz" hint={`Local time now: ${new Intl.DateTimeFormat('en-AU', { timeZone: draft.timezone, hour: 'numeric', minute: '2-digit', weekday: 'short' }).format(new Date())}`}>
              <Select id="ws-tz" value={draft.timezone} onValueChange={(v) => patch({ timezone: v })} options={tzOptions} disabled={!allowed} aria-label="Time zone" />
            </Field>
            <Field label="Currency" htmlFor="ws-currency" hint={`Example: ${fmt.currency(1234.5, draft.currency, 2)}`}>
              <Select id="ws-currency" value={draft.currency} onValueChange={(v) => patch({ currency: v })} options={CURRENCIES} disabled={!allowed} aria-label="Currency" />
            </Field>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Business hours" description={`Outside these hours AI agents answer and replies set expectations. Times are in ${draft.timezone.replace(/_/g, ' ')}.`}>
        <BusinessHoursEditor value={draft.business_hours} onChange={(h) => patch({ business_hours: h })} disabled={!allowed} />
      </SectionCard>

      <SaveBar dirty={dirty} saving={update.isPending} onSave={save} onDiscard={discard} disabled={!valid || !allowed} />
    </fieldset>
  )
}
