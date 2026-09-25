import { CheckCircle2, Clock, Copy, Globe, ImagePlus, Loader2, Palette, RefreshCw, Trash2, XCircle } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import type { Agency } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useUpdate } from '@/data/hooks'
import { EmptyState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/form-controls'
import { Badge, Field, Input } from '@/components/ui/primitives'
import { permissionHint } from '@/lib/permissions'
import { Gate, HEX_RE, SaveBar, SectionCard, SWATCHES, readImageFile, useDraft } from './shared'

type WL = Agency['white_label']
type VerifyState = 'unverified' | 'checking' | 'verified' | 'failed'

const CNAME_TARGET = 'cname.amarsocialchat.com'
const DOMAIN_RE = /^(?!-)([a-z0-9-]{1,63}\.)+[a-z]{2,}$/i
const VKEY = 'asc-settings-domain-verified'

function readVerified(): string[] {
  try {
    return JSON.parse(localStorage.getItem(VKEY) ?? '[]')
  } catch {
    return []
  }
}

export function WhiteLabel() {
  const { agency, can, user } = useWorkspace()
  if (!agency) {
    return (
      <SectionCard title="White-label" description="Rebrand AmarSocialChat as your own product.">
        <EmptyState compact icon={Palette} title="Not part of an agency" description="White-label branding is available on the Agency plan for businesses managing client workspaces." action={<Button size="sm" asChild><Link to="/billing">View plans</Link></Button>} />
      </SectionCard>
    )
  }
  const allowed = can('whitelabel.manage') && agency.owner_id === user?.id
  return <WhiteLabelForm agency={agency} allowed={allowed} />
}

function WhiteLabelForm({ agency, allowed }: { agency: Agency; allowed: boolean }) {
  const lockHint = `${permissionHint('whitelabel.manage')} — only the agency owner can change white-label settings`
  const { draft, patch, dirty, markSaved, discard } = useDraft<WL>(agency.white_label)
  const update = useUpdate('agencies', { success: 'White-label settings saved' })
  const fileRef = useRef<HTMLInputElement>(null)
  const [verified, setVerified] = useState(readVerified)
  const [verify, setVerify] = useState<VerifyState>('unverified')
  if (!draft) return null

  const domain = (draft.custom_domain ?? '').trim().toLowerCase()
  const domainValid = !domain || DOMAIN_RE.test(domain)
  const colourValid = HEX_RE.test(draft.primary_colour)
  const state: VerifyState = verify === 'checking' ? 'checking' : domain && verified.includes(domain) ? 'verified' : verify
  const host = domain.split('.').length > 2 ? domain.split('.')[0] : '@'
  const appName = draft.app_name?.trim() || agency.name

  const onFile = async (file: File | undefined) => {
    if (!file) return
    try {
      patch({ logo_url: await readImageFile(file) })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not use that image')
    }
  }

  const runVerify = () => {
    if (!domain || !domainValid) return
    setVerify('checking')
    setTimeout(() => {
      // Mocked DNS lookup: a real build resolves the CNAME server-side.
      const ok = !domain.endsWith('.local') && !domain.includes('example')
      if (ok) {
        const next = [...new Set([...readVerified(), domain])]
        try { localStorage.setItem(VKEY, JSON.stringify(next)) } catch { /* ignore */ }
        setVerified(next)
        toast.success(`${domain} is verified`, { description: 'SSL certificate issued. Your clients can sign in there now.' })
      } else toast.error('CNAME record not found yet', { description: 'DNS changes can take up to 48 hours to propagate.' })
      setVerify(ok ? 'verified' : 'failed')
    }, 1400)
  }

  const copy = (v: string) => navigator.clipboard?.writeText(v).then(() => toast.success('Copied to clipboard'), () => toast.error('Couldn’t copy'))
  const save = () => update.mutate({ id: agency.id, patch: { white_label: { ...draft, custom_domain: domain || null, app_name: draft.app_name?.trim() || null } } }, { onSuccess: markSaved })

  return (
    <fieldset disabled={!allowed} className="min-w-0 space-y-6">
      {!allowed && <p className="rounded-xl border border-border bg-muted/60 px-4 py-3 text-sm text-muted-foreground">You can view these settings. {lockHint}.</p>}

      <SectionCard
        title={`White-label for ${agency.name}`}
        description="Present the platform to your clients under your own brand."
        actions={
          <label className="flex items-center gap-2 text-sm font-medium">
            <Switch checked={draft.enabled} onCheckedChange={(v) => patch({ enabled: v })} aria-label="Enable white-label" />
            {draft.enabled ? 'Enabled' : 'Disabled'}
          </label>
        }
      >
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            <Field label="App name" htmlFor="wl-name" hint="Shown in the browser tab, emails and the sign-in page.">
              <Input id="wl-name" value={draft.app_name ?? ''} onChange={(e) => patch({ app_name: e.target.value })} placeholder={agency.name} />
            </Field>
            <div className="space-y-1.5">
              <div className="text-[13px] font-medium">Agency logo</div>
              <div className="flex items-center gap-3">
                <div className="flex size-16 items-center justify-center overflow-hidden rounded-xl border border-dashed border-border bg-muted/50">
                  {draft.logo_url ? <img src={draft.logo_url} alt="Agency logo preview" className="size-full object-contain" /> : <ImagePlus className="size-5 text-muted-foreground" />}
                </div>
                <input ref={fileRef} type="file" accept="image/*" className="sr-only" aria-label="Upload agency logo" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />
                <Gate allowed={allowed} hint={lockHint}>
                  <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={!allowed}><ImagePlus /> Upload</Button>
                </Gate>
                {draft.logo_url && <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove agency logo" onClick={() => patch({ logo_url: null })}><Trash2 /></Button>}
              </div>
            </div>
            <Field label="Primary colour" htmlFor="wl-colour" hint={colourValid ? 'Buttons, highlights and the sign-in page accent.' : 'Enter a hex colour such as #F57722.'}>
              <div className="flex items-center gap-2">
                <input type="color" value={colourValid ? draft.primary_colour : '#F57722'} onChange={(e) => patch({ primary_colour: e.target.value })} aria-label="Pick primary colour" className="h-10 w-12 cursor-pointer rounded-[10px] border border-input bg-surface p-1 disabled:cursor-not-allowed" />
                <Input id="wl-colour" value={draft.primary_colour} onChange={(e) => patch({ primary_colour: e.target.value })} className="max-w-36 font-mono uppercase" maxLength={7} aria-invalid={!colourValid} />
                <div className="hidden flex-wrap gap-1.5 sm:flex">
                  {SWATCHES.slice(0, 6).map((s) => (
                    <button key={s.value} type="button" aria-label={`Use ${s.label}`} title={s.label} onClick={() => patch({ primary_colour: s.value })} className="size-6 rounded-full ring-1 ring-border transition hover:scale-110 focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50" style={{ background: s.value }} />
                  ))}
                </div>
              </div>
            </Field>
            <label className="flex items-start justify-between gap-4 rounded-xl border border-border p-3">
              <span>
                <span className="block text-sm font-semibold">Hide “Powered by AmarSocialChat”</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">Removes our name from the footer, live chat widget and emails.</span>
              </span>
              <Switch checked={draft.hide_powered_by} onCheckedChange={(v) => patch({ hide_powered_by: v })} aria-label="Hide powered by" />
            </label>
          </div>

          {/* Live preview */}
          <div aria-label="Brand preview" className="overflow-hidden rounded-xl border border-border bg-background">
            <div className="flex items-center gap-2 border-b border-border bg-surface px-3 py-2.5">
              {draft.logo_url ? <img src={draft.logo_url} alt="" className="size-6 rounded object-contain" /> : <span className="flex size-6 items-center justify-center rounded-md text-xs font-bold text-dark" style={{ background: colourValid ? draft.primary_colour : undefined }}>{appName[0]}</span>}
              <span className="truncate text-sm font-semibold">{appName}</span>
              <span className="ml-auto truncate text-[11px] text-muted-foreground">{domain || 'app.amarsocialchat.com'}</span>
            </div>
            <div className="space-y-3 p-4">
              <div className="text-sm font-semibold">Sign in to {appName}</div>
              <div className="h-8 rounded-lg border border-border bg-surface" />
              <div className="h-8 rounded-lg border border-border bg-surface" />
              <div className="flex h-9 items-center justify-center rounded-lg text-sm font-semibold text-dark" style={{ background: colourValid ? draft.primary_colour : undefined }}>Sign in</div>
              {!draft.hide_powered_by && <div className="text-center text-[11px] text-muted-foreground">Powered by AmarSocialChat</div>}
            </div>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Custom domain"
        description="Let clients sign in at your own address, e.g. app.youragency.com.au."
        actions={
          domain && domainValid ? (
            state === 'verified' ? <Badge variant="success"><CheckCircle2 /> Verified</Badge>
            : state === 'checking' ? <Badge variant="info"><Loader2 className="animate-spin" /> Checking DNS</Badge>
            : state === 'failed' ? <Badge variant="danger"><XCircle /> Not found</Badge>
            : <Badge variant="warning"><Clock /> Pending verification</Badge>
          ) : undefined
        }
      >
        <div className="space-y-4">
          <Field label="Domain" htmlFor="wl-domain" hint={domainValid ? undefined : 'Enter a domain such as app.youragency.com.au (no https://).'}>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Globe className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="wl-domain" value={draft.custom_domain ?? ''} onChange={(e) => { patch({ custom_domain: e.target.value.replace(/^https?:\/\//, '').replace(/\/.*$/, '') }); setVerify('unverified') }} placeholder="app.youragency.com.au" className="pl-9" aria-invalid={!domainValid} />
              </div>
              <Gate allowed={allowed} hint={lockHint}>
                <Button type="button" variant="outline" onClick={runVerify} disabled={!allowed || !domain || !domainValid || state === 'checking'}>
                  <RefreshCw className={state === 'checking' ? 'animate-spin' : undefined} /> {state === 'verified' ? 'Re-check' : 'Verify'}
                </Button>
              </Gate>
            </div>
          </Field>

          {domain && domainValid && (
            <div className="space-y-2">
              <p className="text-sm">Add this record at your DNS provider (e.g. Cloudflare, GoDaddy, VentraIP), then select <strong>Verify</strong>. Changes can take up to 48 hours.</p>
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[520px] text-sm">
                  <thead>
                    <tr className="bg-muted/50 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      <th className="px-4 py-2">Type</th>
                      <th className="px-4 py-2">Host / name</th>
                      <th className="px-4 py-2">Value / points to</th>
                      <th className="px-4 py-2">TTL</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="px-4 py-3"><Badge variant="info">CNAME</Badge></td>
                      <td className="px-4 py-3">
                        <button type="button" onClick={() => copy(host)} className="inline-flex items-center gap-1.5 rounded-md font-mono text-[13px] hover:text-[#2b6cb0] dark:hover:text-accent" aria-label={`Copy host ${host}`}>{host} <Copy className="size-3.5" /></button>
                      </td>
                      <td className="px-4 py-3">
                        <button type="button" onClick={() => copy(CNAME_TARGET)} className="inline-flex items-center gap-1.5 rounded-md font-mono text-[13px] hover:text-[#2b6cb0] dark:hover:text-accent" aria-label="Copy CNAME target">{CNAME_TARGET} <Copy className="size-3.5" /></button>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">Auto / 3600</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              {host === '@' && <p className="text-xs text-muted-foreground">Root domains can’t use CNAME at most providers — use a subdomain such as app.{domain}, or an ALIAS/ANAME record.</p>}
              {state === 'verified' && <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><CheckCircle2 className="size-3.5 text-success" /> SSL certificate active. Clients can sign in at https://{domain}</p>}
            </div>
          )}
        </div>
      </SectionCard>

      <SaveBar dirty={dirty} saving={update.isPending} onSave={save} onDiscard={discard} disabled={!allowed || !colourValid || !domainValid} />
    </fieldset>
  )
}
