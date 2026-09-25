// Webhooks: endpoints, signing secret, enable toggle, mocked test delivery and delivery log.

import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, Eye, EyeOff, MoreHorizontal, Pencil, Plus, RotateCw, Send, Trash2, Webhook as WebhookIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { Webhook } from '@shared/types.ts'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/form-controls'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/overlays'
import { Badge, Card } from '@/components/ui/primitives'
import { useList, useRemove, useUpdate } from '@/data/hooks'
import { useWorkspace } from '@/app/session'
import { cn, fmt, sleep } from '@/lib/utils'
import { eventLabel } from './catalogue'
import { ConfirmDialog, CopyButton, Guarded, newWebhookSecret, nowIso, randomToken } from './parts'
import { WebhookDialog } from './WebhookDialog'

export function Webhooks() {
  const hooksQ = useList('webhooks', { order: [{ column: 'created_at', ascending: false }] })
  const remove = useRemove('webhooks', { success: 'Webhook deleted' })
  const [editing, setEditing] = useState<Webhook | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleting, setDeleting] = useState<Webhook | null>(null)

  const openNew = () => { setEditing(null); setDialogOpen(true) }
  const newBtn = <Guarded>{(d) => <Button size="sm" disabled={d} onClick={openNew}><Plus /> Add webhook</Button>}</Guarded>

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Send workspace events to your own systems in real time. Every request is signed with an <span className="whitespace-nowrap font-mono text-xs">X-AmarSocialChat-Signature</span> header (HMAC-SHA256 of the body using the endpoint’s secret). Failed deliveries retry with backoff for 24 hours.
        </p>
        {newBtn}
      </div>

      {hooksQ.isLoading ? (
        <Card className="p-5"><ListSkeleton rows={3} /></Card>
      ) : hooksQ.isError ? (
        <ErrorState error={hooksQ.error} onRetry={() => hooksQ.refetch()} />
      ) : (hooksQ.data ?? []).length === 0 ? (
        <Card>
          <EmptyState icon={WebhookIcon} title="No webhooks yet" description="Add an endpoint to receive new messages, leads, closed conversations and more as they happen." action={newBtn} />
        </Card>
      ) : (
        <div className="space-y-4">
          {hooksQ.data!.map((w) => (
            <WebhookCard key={w.id} webhook={w} onEdit={() => { setEditing(w); setDialogOpen(true) }} onDelete={() => setDeleting(w)} />
          ))}
        </div>
      )}

      <WebhookDialog open={dialogOpen} onOpenChange={setDialogOpen} webhook={editing} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title="Delete webhook?"
        description={<>Events will stop being sent to <span className="break-all font-mono text-foreground">{deleting?.url}</span> and its delivery history will be removed.</>}
        confirmLabel="Delete webhook"
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </>
  )
}

function WebhookCard({ webhook: w, onEdit, onDelete }: { webhook: Webhook; onEdit: () => void; onDelete: () => void }) {
  const { can } = useWorkspace()
  const update = useUpdate('webhooks')
  const [reveal, setReveal] = useState(false)
  const [showLog, setShowLog] = useState(false)
  const [testing, setTesting] = useState<string | null>(null)
  const deliveries = [...(w.deliveries ?? [])].sort((a, b) => b.at.localeCompare(a.at))
  const recent = deliveries.slice(0, 20)
  const failures = recent.filter((d) => d.status >= 400).length
  const canManage = can('integrations.manage')

  const sendTest = async (event: string) => {
    setTesting(event)
    const started = performance.now()
    await sleep(250 + Math.random() * 650)
    // Mocked delivery: the URL decides the outcome so failures are easy to demo.
    const fail = /fail|error|500/i.test(w.url) || Math.random() < 0.08
    const status = fail ? (/404/.test(w.url) ? 404 : 500) : 200
    const delivery = { id: randomToken(12), event, status, at: nowIso(), duration_ms: Math.round(performance.now() - started) }
    update.mutate({ id: w.id, patch: { deliveries: [delivery, ...(w.deliveries ?? [])].slice(0, 50) } }, {
      onSuccess: () => {
        setShowLog(true)
        if (fail) toast.error(`Test ${event} failed with HTTP ${status}`, { description: 'Your endpoint returned an error. Check its logs and try again.' })
        else toast.success(`Test ${event} delivered`, { description: `HTTP 200 in ${delivery.duration_ms} ms` })
      },
      onSettled: () => setTesting(null),
    })
  }

  return (
    <Card className={cn('p-5', !w.enabled && 'opacity-80')}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="min-w-0 break-all font-mono text-sm font-semibold">{w.url}</h3>
            <Badge variant={w.enabled ? 'success' : 'muted'}>{w.enabled ? 'Active' : 'Paused'}</Badge>
            {failures > 0 && <Badge variant="danger">{failures} failed recently</Badge>}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {w.events.map((e) => <Badge key={e} variant="outline" title={e}>{eventLabel(e)}</Badge>)}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Guarded>
            {(d) => <Switch checked={w.enabled} disabled={d || update.isPending} aria-label={w.enabled ? 'Pause webhook' : 'Enable webhook'} onCheckedChange={(v) => update.mutate({ id: w.id, patch: { enabled: v } }, { onSuccess: () => toast.success(v ? 'Webhook enabled' : 'Webhook paused') })} />}
          </Guarded>
          {canManage ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" disabled={!w.enabled || !!testing} loading={!!testing} title={w.enabled ? undefined : 'Enable the webhook to send a test'}>
                  {!testing && <Send />} Send test event
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuLabel>Send a sample payload</DropdownMenuLabel>
                {w.events.map((e) => <DropdownMenuItem key={e} onSelect={() => sendTest(e)}><span className="font-mono text-xs">{e}</span></DropdownMenuItem>)}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Guarded>{(d) => <Button size="sm" variant="outline" disabled={d}><Send /> Send test event</Button>}</Guarded>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon-sm" variant="ghost" aria-label={`More actions for ${w.url}`}><MoreHorizontal /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <Guarded className="block">{(d) => <DropdownMenuItem disabled={d} onSelect={onEdit}><Pencil /> Edit</DropdownMenuItem>}</Guarded>
              <Guarded className="block">
                {(d) => <DropdownMenuItem disabled={d} onSelect={() => update.mutate({ id: w.id, patch: { secret: newWebhookSecret() } }, { onSuccess: () => { setReveal(true); toast.success('Signing secret rolled', { description: 'Update your endpoint to use the new secret.' }) } })}><RotateCw /> Roll secret</DropdownMenuItem>}
              </Guarded>
              <DropdownMenuSeparator />
              <Guarded className="block">{(d) => <DropdownMenuItem destructive disabled={d} onSelect={onDelete}><Trash2 /> Delete</DropdownMenuItem>}</Guarded>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Signing secret */}
      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-muted/60 px-3 py-2">
        <span className="text-xs font-medium text-muted-foreground">Signing secret</span>
        <code className="min-w-0 flex-1 truncate font-mono text-xs">{reveal && canManage ? w.secret : `whsec_${'•'.repeat(20)}`}</code>
        <Guarded>
          {(d) => <Button size="icon-sm" variant="ghost" disabled={d} onClick={() => setReveal((r) => !r)} aria-label={reveal ? 'Hide secret' : 'Reveal secret'}>{reveal ? <EyeOff /> : <Eye />}</Button>}
        </Guarded>
        <Guarded>{(d) => <CopyButton value={w.secret} label="Copy secret" iconOnly disabled={d} />}</Guarded>
      </div>

      {/* Delivery log */}
      <div className="mt-4">
        <button onClick={() => setShowLog((s) => !s)} aria-expanded={showLog} className="flex items-center gap-1.5 rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">
          <ChevronDown className={cn('size-4 transition-transform', !showLog && '-rotate-90')} />
          Recent deliveries <span className="text-muted-foreground">({deliveries.length})</span>
          {deliveries[0] && <span className="ml-1 text-xs font-normal text-muted-foreground">· last {fmt.relative(deliveries[0].at)}</span>}
        </button>
        <AnimatePresence initial={false}>
          {showLog && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              {recent.length === 0 ? (
                <EmptyState compact icon={Send} title="No deliveries yet" description="Send a test event to check your endpoint responds with a 2xx status." />
              ) : (
                <div className="mt-3 overflow-x-auto rounded-xl border border-border">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 font-medium">Status</th>
                        <th className="px-3 py-2 font-medium">Event</th>
                        <th className="px-3 py-2 text-right font-medium">Latency</th>
                        <th className="px-3 py-2 font-medium">Sent</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent.map((d) => (
                        <tr key={d.id} className="border-t border-border/70">
                          <td className="px-3 py-2"><Badge variant={d.status < 300 ? 'success' : d.status < 500 ? 'warning' : 'danger'} className="font-mono">{d.status} {d.status < 300 ? 'OK' : d.status === 404 ? 'Not found' : 'Error'}</Badge></td>
                          <td className="px-3 py-2 font-mono text-xs">{d.event}</td>
                          <td className={cn('px-3 py-2 text-right tabular-nums', d.duration_ms > 700 && 'font-semibold')}>{fmt.number(d.duration_ms)} ms</td>
                          <td className="px-3 py-2 text-muted-foreground" title={fmt.dateTime(d.at)}>{fmt.dateTime(d.at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Card>
  )
}
