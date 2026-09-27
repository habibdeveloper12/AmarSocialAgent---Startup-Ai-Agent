// Mock of the Stripe Billing Portal (opened when the `billing` handler returns /billing?portal=1).
// The subscription tables are service-role only, so every change here is a request that the
// payment provider confirms via webhook â€” the UI just acknowledges it.

import { CreditCard, FileText, Mail, Receipt, XCircle } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import type { Subscription } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter, Sheet, SheetContent } from '@/components/ui/overlays'
import { Badge, Field, Input, Separator, Textarea } from '@/components/ui/primitives'
import { fmt } from '@/lib/utils'
import { intervalPrice, PLAN_BY_ID, priceLabel } from './catalogue'
import { OwnerGate, SubscriptionStatus, useCanManageBilling } from './shared'

export function PortalSheet({ open, onClose, subscription }: { open: boolean; onClose: () => void; subscription: Subscription | null }) {
  const navigate = useNavigate()
  const { profile, workspace } = useWorkspace()
  const canManage = useCanManageBilling()
  const [email, setEmail] = useState('')
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [reason, setReason] = useState('')
  const plan = subscription ? PLAN_BY_ID[subscription.plan] : null
  const billingEmail = email || profile?.email || ''

  return (
    <>
      <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
        <SheetContent title="Billing portal" description="Manage your payment method, billing details and subscription." width="max-w-md">
          <div className="space-y-6 p-5">
            {subscription && plan && (
              <section aria-labelledby="portal-plan" className="rounded-xl border border-border/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 id="portal-plan" className="font-semibold">{plan.name} plan</h3>
                  <SubscriptionStatus status={subscription.status} />
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {priceLabel(intervalPrice(plan, subscription.interval), workspace?.currency ?? 'AUD')} per {subscription.interval === 'year' ? 'year' : 'month'} Â·
                  {subscription.status === 'cancelled' ? ' ends ' : ' renews '}{fmt.date(subscription.current_period_end)}
                </p>
                <Button variant="link" size="sm" className="mt-1 h-auto px-0" onClick={() => { onClose(); navigate('/billing/plans') }}>Change plan</Button>
              </section>
            )}

            <section aria-labelledby="portal-pm" className="space-y-3">
              <h3 id="portal-pm" className="flex items-center gap-2 text-sm font-semibold"><CreditCard className="size-4 text-muted-foreground" aria-hidden /> Payment method</h3>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 p-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-8 w-12 place-items-center rounded-md bg-secondary text-[11px] font-bold text-secondary-foreground">VISA</span>
                  <div className="text-sm">
                    <div className="font-medium">Visa ending 4242</div>
                    <div className="text-xs text-muted-foreground">Expires 08/2028</div>
                  </div>
                </div>
                <Badge variant="muted">Default</Badge>
              </div>
              <OwnerGate>
                <Button variant="outline" size="sm" disabled={!canManage} onClick={() => toast.success('Payment method updated', { description: 'Your new card will be used from the next invoice.' })}>
                  Update card
                </Button>
              </OwnerGate>
            </section>

            <Separator />

            <section aria-labelledby="portal-details" className="space-y-3">
              <h3 id="portal-details" className="flex items-center gap-2 text-sm font-semibold"><Mail className="size-4 text-muted-foreground" aria-hidden /> Billing details</h3>
              <Field label="Billing email" htmlFor="billing-email" hint="Invoices and payment receipts are sent here.">
                <Input id="billing-email" type="email" value={billingEmail} disabled={!canManage} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field label="Business name" htmlFor="billing-name">
                <Input id="billing-name" defaultValue={workspace?.name ?? ''} disabled={!canManage} />
              </Field>
              <Field label="ABN (optional)" htmlFor="billing-abn">
                <Input id="billing-abn" placeholder="12 345 678 901" disabled={!canManage} />
              </Field>
              <OwnerGate>
                <Button size="sm" disabled={!canManage || !/^\S+@\S+\.\S+$/.test(billingEmail)} onClick={() => toast.success('Billing details saved')}>
                  Save details
                </Button>
              </OwnerGate>
            </section>

            <Separator />

            <section aria-labelledby="portal-history" className="space-y-2">
              <h3 id="portal-history" className="flex items-center gap-2 text-sm font-semibold"><Receipt className="size-4 text-muted-foreground" aria-hidden /> Invoice history</h3>
              <Button variant="link" size="sm" className="h-auto px-0" onClick={() => { onClose(); navigate('/billing/invoices') }}>
                <FileText /> View and download invoices
              </Button>
            </section>

            {subscription && subscription.status !== 'cancelled' && (
              <>
                <Separator />
                <section aria-labelledby="portal-cancel" className="space-y-2">
                  <h3 id="portal-cancel" className="flex items-center gap-2 text-sm font-semibold"><XCircle className="size-4 text-danger" aria-hidden /> Cancel plan</h3>
                  <p className="text-sm text-muted-foreground">Youâ€™ll keep access until {fmt.date(subscription.current_period_end)}. AI agents, voice agents and scheduled posts stop after that.</p>
                  <OwnerGate>
                    <Button variant="destructive" size="sm" disabled={!canManage} onClick={() => setConfirmCancel(true)}>Cancel plan</Button>
                  </OwnerGate>
                </section>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <DialogContent size="sm" title="Cancel your plan?" description={subscription ? `Your ${plan?.name} plan stays active until ${fmt.date(subscription.current_period_end)}.` : undefined}>
          <DialogBody>
            <Field label="Why are you cancelling? (optional)" htmlFor="cancel-reason">
              <Textarea id="cancel-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Help us improve AmarSocialChat" />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmCancel(false)}>Keep my plan</Button>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirmCancel(false)
                setReason('')
                toast.success('Cancellation requested', { description: 'Your plan will be cancelled at the end of the billing period. You can resubscribe any time.' })
              }}
            >
              Cancel plan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
