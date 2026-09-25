// API keys: create (full key shown once), masked list, revoke, and a short REST API snippet.

import { AlertTriangle, BookOpen, KeyRound, Plus, ShieldOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { ApiKey } from '@shared/types.ts'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Checkbox, Switch } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Input, Label } from '@/components/ui/primitives'
import { useInsert, useList, useUpdate } from '@/data/hooks'
import { cn, fmt } from '@/lib/utils'
import { API_SCOPES } from './catalogue'
import { ConfirmDialog, CopyButton, Guarded, randomToken, sha256 } from './parts'

const DOCS_URL = 'https://docs.amarsocialchat.com/api'
const API_BASE = 'https://api.amarsocialchat.com/v1'

export function ApiKeys() {
  const keysQ = useList('api_keys', { order: [{ column: 'created_at', ascending: false }] })
  const update = useUpdate('api_keys')
  const [createOpen, setCreateOpen] = useState(false)
  const [created, setCreated] = useState<{ name: string; key: string } | null>(null)
  const [revoking, setRevoking] = useState<ApiKey | null>(null)
  const [showRevoked, setShowRevoked] = useState(false)

  const all = keysQ.data ?? []
  const keys = all.filter((k) => showRevoked || !k.revoked)
  const revokedCount = all.filter((k) => k.revoked).length
  const newBtn = <Guarded>{(d) => <Button size="sm" disabled={d} onClick={() => setCreateOpen(true)}><Plus /> Create API key</Button>}</Guarded>

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-xl text-sm text-muted-foreground">Keys give your own software access to this workspace’s REST API. Treat them like passwords — anyone with a key can act with its scopes.</p>
          <div className="flex items-center gap-3">
            {revokedCount > 0 && (
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <Switch checked={showRevoked} onCheckedChange={setShowRevoked} aria-label="Show revoked keys" /> Show revoked ({revokedCount})
              </label>
            )}
            {newBtn}
          </div>
        </div>

        {keysQ.isLoading ? (
          <Card className="p-5"><ListSkeleton rows={3} /></Card>
        ) : keysQ.isError ? (
          <ErrorState error={keysQ.error} onRetry={() => keysQ.refetch()} />
        ) : keys.length === 0 ? (
          <Card>
            <EmptyState icon={KeyRound} title={all.length ? 'No active API keys' : 'No API keys yet'} description="Create a key to connect your website forms, internal tools or a custom integration." action={newBtn} />
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-sm">
                <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Name</th>
                    <th className="px-4 py-2.5 font-medium">Key</th>
                    <th className="px-4 py-2.5 font-medium">Scopes</th>
                    <th className="px-4 py-2.5 font-medium">Last used</th>
                    <th className="px-4 py-2.5 font-medium">Created</th>
                    <th className="px-4 py-2.5"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {keys.map((k) => (
                    <tr key={k.id} className={cn('border-t border-border/70 align-top', k.revoked && 'text-muted-foreground')}>
                      <td className="min-w-[160px] px-4 py-3">
                        <div className="font-medium text-foreground">{k.name}</div>
                        {k.revoked && <Badge variant="muted" className="mt-1"><ShieldOff /> Revoked</Badge>}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">{k.prefix}<span className="text-muted-foreground">{'•'.repeat(12)}</span></td>
                      <td className="px-4 py-3">
                        <div className="flex max-w-[240px] flex-wrap gap-1">
                          {k.scopes.map((s) => <Badge key={s} variant="outline" className="font-mono" title={API_SCOPES.find((x) => x.value === s)?.label}>{s}</Badge>)}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap" title={fmt.dateTime(k.last_used_at)}>{k.last_used_at ? fmt.relative(k.last_used_at) : 'Never'}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{fmt.date(k.created_at)}</td>
                      <td className="px-4 py-3 text-right">
                        {!k.revoked && <Guarded>{(d) => <Button size="sm" variant="ghost" className="text-danger" disabled={d} onClick={() => setRevoking(k)}>Revoke</Button>}</Guarded>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      <DocsCard />

      <CreateKeyDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={(name, key) => { setCreateOpen(false); setCreated({ name, key }) }} />
      <ShowKeyDialog created={created} onClose={() => setCreated(null)} />
      <ConfirmDialog
        open={!!revoking}
        onOpenChange={(v) => !v && setRevoking(null)}
        title={`Revoke “${revoking?.name ?? ''}”?`}
        description={<>Requests using <span className="font-mono text-foreground">{revoking?.prefix}…</span> will be rejected with <span className="font-mono">401 Unauthorised</span> straight away. This can’t be undone.</>}
        confirmLabel="Revoke key"
        loading={update.isPending}
        onConfirm={() => revoking && update.mutate({ id: revoking.id, patch: { revoked: true } }, { onSuccess: () => { toast.success(`${revoking.name} revoked`); setRevoking(null) } })}
      />
    </div>
  )
}

function CreateKeyDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (v: boolean) => void; onCreated: (name: string, key: string) => void }) {
  const [name, setName] = useState('')
  const [scopes, setScopes] = useState<string[]>([])
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const insert = useInsert('api_keys')

  useEffect(() => {
    if (open) { setName(''); setScopes(['contacts:read']); setTouched(false) }
  }, [open])

  const submit = async () => {
    setTouched(true)
    if (!name.trim() || !scopes.length) return
    setBusy(true)
    try {
      const key = `asc_live_${randomToken(32)}`
      // Only the hash and a short prefix are stored; the full key is shown once.
      await insert.mutateAsync({ name: name.trim(), prefix: key.slice(0, 13), key_hash: 'sha256:' + (await sha256(key)), scopes, last_used_at: null, revoked: false })
      onCreated(name.trim(), key)
    } catch {
      /* hook toasts the error */
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md" title="Create API key" description="Give the key a name you’ll recognise and only the scopes it needs.">
        <form onSubmit={(e) => { e.preventDefault(); submit() }}>
          <DialogBody>
            <Field label="Name" htmlFor="key-name">
              <Input id="key-name" autoFocus placeholder="e.g. Website booking form" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={touched && !name.trim()} maxLength={60} />
            </Field>
            {touched && !name.trim() && <p role="alert" className="-mt-2 text-xs text-danger">Enter a name.</p>}
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Scopes</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {API_SCOPES.map((s) => {
                  const on = scopes.includes(s.value)
                  return (
                    <label key={s.value} className={cn('flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-sm transition', on ? 'border-primary bg-primary-soft' : 'border-border hover:border-muted-foreground/40')}>
                      <Checkbox className="mt-0.5" checked={on} onCheckedChange={(v) => setScopes((x) => (v === true ? [...x, s.value] : x.filter((y) => y !== s.value)))} />
                      <span>
                        <span className="block">{s.label}</span>
                        <span className="block font-mono text-[11px] text-muted-foreground">{s.value}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
              {touched && !scopes.length && <p role="alert" className="mt-2 text-xs text-danger">Choose at least one scope.</p>}
            </fieldset>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={busy}>Create key</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ShowKeyDialog({ created, onClose }: { created: { name: string; key: string } | null; onClose: () => void }) {
  const [confirmed, setConfirmed] = useState(false)
  useEffect(() => { if (created) setConfirmed(false) }, [created])
  return (
    <Dialog open={!!created} onOpenChange={(v) => !v && confirmed && onClose()}>
      <DialogContent size="md" title="Copy your new API key" description={created?.name} hideClose>
        <DialogBody>
          <div className="flex items-start gap-2.5 rounded-xl bg-warning-soft p-3 text-sm">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
            This is the only time the full key is shown. Store it somewhere safe, like a password manager or your server’s environment variables.
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/50 p-2 pl-3">
            <code className="min-w-0 flex-1 break-all font-mono text-[13px]" data-testid="new-api-key">{created?.key}</code>
            {created && <CopyButton value={created.key} />}
          </div>
          <div className="flex items-center gap-2.5">
            <Checkbox id="key-saved" checked={confirmed} onCheckedChange={(v) => setConfirmed(v === true)} />
            <Label htmlFor="key-saved" className="font-normal">I’ve copied and stored this key</Label>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button disabled={!confirmed} onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DocsCard() {
  const snippet = `curl ${API_BASE}/contacts \\
  -H "Authorization: Bearer $AMARSOCIALCHAT_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Olivia Chen","email":"olivia@example.com.au","tags":["website"]}'`
  return (
    <Card className="h-fit min-w-0">
      <CardHeader className="block">
        <CardTitle className="flex items-center gap-2"><BookOpen className="size-4" /> Quick start</CardTitle>
        <CardDescription>Create a contact with the REST API. Responses are JSON; rate limit is 120 requests per minute per key.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="relative">
          <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-xl border border-border bg-muted/60 p-4 pr-12 font-mono text-[12px] leading-relaxed text-foreground"><code>{snippet}</code></pre>
          <CopyButton value={snippet} label="Copy snippet" iconOnly className="absolute right-2 top-2" />
        </div>
        <ul className="space-y-1 text-xs text-muted-foreground">
          <li><span className="font-mono text-foreground">GET /contacts</span> needs <span className="font-mono">contacts:read</span></li>
          <li><span className="font-mono text-foreground">POST /messages</span> needs <span className="font-mono">messages:write</span></li>
          <li><span className="font-mono text-foreground">GET /leads</span> needs <span className="font-mono">leads:read</span></li>
        </ul>
        <a href={DOCS_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-[#2b6cb0] underline-offset-2 hover:underline dark:text-accent">
          Read the full API reference
        </a>
      </CardContent>
    </Card>
  )
}
