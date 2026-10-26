// Connect a WhatsApp Business number with the Cloud API details from the Meta app dashboard.
import { useQueryClient } from '@tanstack/react-query'
import { Lock } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { Channel } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { ChannelIcon } from '@/components/channel'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Field, Input } from '@/components/ui/primitives'

export function WhatsAppConnectDialog({ open, onOpenChange, channel }: { open: boolean; onOpenChange: (v: boolean) => void; channel?: Channel | null }) {
  const { backend, workspace } = useWorkspace()
  const qc = useQueryClient()
  const [phoneNumberId, setPhoneNumberId] = useState(channel?.external_id ?? '')
  const [wabaId, setWabaId] = useState((channel?.settings as { whatsapp?: { waba_id?: string } } | undefined)?.whatsapp?.waba_id ?? '')
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)

  const connect = async () => {
    setBusy(true)
    try {
      const row = await backend.invoke<Channel>('whatsapp', { step: 'connect', workspaceId: workspace.id, phoneNumberId, wabaId, token })
      await qc.invalidateQueries({ queryKey: ['channels'] })
      toast.success(`${row.name} connected`, { description: 'Incoming WhatsApp messages will appear in your inbox.' })
      onOpenChange(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Couldn’t connect', { duration: 10000 })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md" title={<span className="flex items-center gap-2.5"><ChannelIcon type="whatsapp" size={28} />{channel ? 'Reconnect WhatsApp' : 'Connect WhatsApp Business'}</span>} description="Uses the official WhatsApp Cloud API from Meta.">
        <DialogBody>
          <Field label="Phone number ID" htmlFor="wa-phone"><Input id="wa-phone" value={phoneNumberId} onChange={(e) => setPhoneNumberId(e.target.value.trim())} inputMode="numeric" placeholder="123456789012345" /></Field>
          <Field label="WhatsApp Business Account ID" htmlFor="wa-waba"><Input id="wa-waba" value={wabaId} onChange={(e) => setWabaId(e.target.value.trim())} inputMode="numeric" placeholder="987654321098765" /></Field>
          <Field label="Access token" hint="A permanent System User token is best; the temporary token from API Setup lasts 24 hours." htmlFor="wa-token"><Input id="wa-token" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" /></Field>
          <ol className="list-decimal space-y-1 rounded-xl bg-muted/70 p-3 pl-7 text-xs text-muted-foreground">
            <li>In your Meta app, open <strong className="text-foreground">WhatsApp → API Setup</strong>.</li>
            <li>Copy the <strong className="text-foreground">Phone number ID</strong> and <strong className="text-foreground">WhatsApp Business Account ID</strong>.</li>
            <li>For a permanent token: Business Settings → <strong className="text-foreground">System users</strong> → Generate token with <code>whatsapp_business_messaging</code> and <code>whatsapp_business_management</code>.</li>
          </ol>
          <div className="flex items-start gap-2.5 text-xs text-muted-foreground"><Lock className="mt-0.5 size-4 shrink-0" />The token is encrypted and never shown again.</div>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={connect} loading={busy} disabled={!phoneNumberId || !wabaId || !token}>Connect number</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
