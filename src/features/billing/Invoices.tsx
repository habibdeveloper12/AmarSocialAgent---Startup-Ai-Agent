import { Download, FileText } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Invoice, Subscription, Workspace } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { EmptyState, ErrorState, ListSkeleton, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/primitives'
import { downloadFile, fmt } from '@/lib/utils'
import { PLAN_BY_ID } from './catalogue'
import { useInvoices, useSubscription } from './useBillingData'

const GST_RATE = 0.1

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!)

/** Simple printable HTML tax invoice. Amounts are treated as ex. GST. */
export function invoiceHtml(inv: Invoice, workspace: Workspace | null, subscription: Subscription | null) {
  const cur = inv.currency || 'AUD'
  const gst = Math.round(inv.amount * GST_RATE * 100) / 100
  const total = inv.amount + gst
  const planName = subscription ? PLAN_BY_ID[subscription.plan].name : 'Subscription'
  const status = inv.status === 'paid' ? 'Paid' : inv.status === 'open' ? 'Due' : 'Void'
  return `<!doctype html>
<html lang="en-AU"><head><meta charset="utf-8"><title>${esc(inv.number)}</title>
<style>
  body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#393939;max-width:720px;margin:40px auto;padding:0 24px}
  h1{font-size:24px;margin:0} .muted{color:#6b6b6b;font-size:13px}
  header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #F57722;padding-bottom:16px;margin-bottom:24px}
  table{width:100%;border-collapse:collapse;margin-top:24px} th,td{text-align:left;padding:10px 8px;border-bottom:1px solid #e5e5e5;font-size:14px}
  td.r,th.r{text-align:right} tfoot td{font-weight:600} .badge{display:inline-block;padding:2px 10px;border-radius:999px;background:#eee;font-size:12px;font-weight:600}
</style></head><body>
<header>
  <div><h1>Tax invoice</h1><div class="muted">AmarSocialChat Pty Ltd · ABN 12 345 678 901</div></div>
  <div style="text-align:right"><strong>${esc(inv.number)}</strong><div class="muted">Issued ${esc(fmt.date(inv.issued_at))}</div><span class="badge">${status}</span></div>
</header>
<p><strong>Billed to</strong><br>${esc(workspace?.name ?? 'Workspace')}</p>
<table>
  <thead><tr><th>Description</th><th>Period</th><th class="r">Amount</th></tr></thead>
  <tbody><tr><td>${esc(planName)} plan</td><td>${esc(inv.period_label)}</td><td class="r">${esc(fmt.currency(inv.amount, cur, 2))}</td></tr></tbody>
  <tfoot>
    <tr><td colspan="2" class="r">GST (10%)</td><td class="r">${esc(fmt.currency(gst, cur, 2))}</td></tr>
    <tr><td colspan="2" class="r">Total (${esc(cur)})</td><td class="r">${esc(fmt.currency(total, cur, 2))}</td></tr>
  </tfoot>
</table>
<p class="muted" style="margin-top:32px">Thank you for your business. Questions about this invoice? Contact billing@amarsocialchat.com.</p>
</body></html>`
}

export function InvoicesCard({ limit }: { limit?: number }) {
  const { workspace } = useWorkspace()
  const { subscription } = useSubscription()
  const q = useInvoices()
  const rows = limit ? q.data?.slice(0, limit) : q.data

  return (
    <Card>
      <CardHeader>
        <div className="min-w-0">
          <CardTitle>Invoices</CardTitle>
          <CardDescription>Tax invoices for your subscription. Amounts shown ex. GST in AUD.</CardDescription>
        </div>
        {limit && (q.data?.length ?? 0) > limit && (
          <Link to="/billing/invoices" className="shrink-0 text-sm font-medium text-[#2b6cb0] hover:underline dark:text-accent">View all</Link>
        )}
      </CardHeader>
      {q.isLoading ? (
        <ListSkeleton rows={limit ?? 6} className="px-5 pb-5" />
      ) : q.error ? (
        <div className="px-5 pb-5"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>
      ) : !rows?.length ? (
        <div className="px-5 pb-5">
          <EmptyState compact icon={FileText} title="No invoices yet" description="Your first invoice is issued when your trial converts to a paid plan." action={<Link className="text-sm font-medium text-[#2b6cb0] hover:underline dark:text-accent" to="/billing/plans">Compare plans</Link>} />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-y border-border/60 text-left text-xs text-muted-foreground">
                <th scope="col" className="px-5 py-2.5 font-medium">Invoice</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Date</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Period</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Amount</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Status</th>
                <th scope="col" className="px-5 py-2.5 text-right font-medium"><span className="sr-only">Download</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((inv) => (
                <tr key={inv.id} className="whitespace-nowrap border-b border-border/40 last:border-0 hover:bg-muted/40">
                  <td className="px-5 py-3 font-medium tabular-nums">{inv.number}</td>
                  <td className="px-3 py-3 text-muted-foreground">{fmt.date(inv.issued_at)}</td>
                  <td className="px-3 py-3 text-muted-foreground">{inv.period_label}</td>
                  <td className="px-3 py-3 text-right font-medium tabular-nums">{fmt.currency(inv.amount, inv.currency || 'AUD', 2)}</td>
                  <td className="px-3 py-3"><StatusBadge status={inv.status} label={inv.status === 'open' ? 'Due' : undefined} /></td>
                  <td className="px-5 py-3 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Download invoice ${inv.number}`}
                      onClick={() => downloadFile(`${inv.number}.html`, invoiceHtml(inv, workspace, subscription), 'text/html')}
                    >
                      <Download /> <span className="hidden sm:inline">Download</span>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
