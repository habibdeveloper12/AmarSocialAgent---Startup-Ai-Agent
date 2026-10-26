// Connect a WordPress website with an Application Password (built into WordPress 5.6+).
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

export function WordPressConnectDialog({ open, onOpenChange, channel }: { open: boolean; onOpenChange: (v: boolean) => void; channel?: Channel | null }) {
  const { backend, workspace } = useWorkspace()
  const qc = useQueryClient()
  const [url, setUrl] = useState(channel?.external_id ?? '')
  const [username, setUsername] = useState('')
  const [appPassword, setAppPassword] = useState('')
  const [busy, setBusy] = useState(false)

  const connect = async () => {
    setBusy(true)
    try {
      const row = await backend.invoke<Channel>('wordpress', { step: 'connect', workspaceId: workspace.id, site: { url, username, appPassword } })
      await qc.invalidateQueries({ queryKey: ['channels'] })
      toast.success(`${row.name} connected`, { description: 'Write your first article in Publisher → Blog.' })
      onOpenChange(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Couldn’t connect', { duration: 10000 })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md" title={<span className="flex items-center gap-2.5"><ChannelIcon type="wordpress" size={28} />{channel ? 'Reconnect WordPress' : 'Connect a WordPress website'}</span>} description="Publish AI-written, SEO-ready articles straight to your site.">
        <DialogBody>
          <Field label="Website address" htmlFor="wp-url"><Input id="wp-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://yourbusiness.com.au" autoComplete="off" /></Field>
          <Field label="WordPress username" hint="An Editor or Administrator account." htmlFor="wp-user"><Input id="wp-user" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" /></Field>
          <Field label="Application password" htmlFor="wp-pass"><Input id="wp-pass" type="password" value={appPassword} onChange={(e) => setAppPassword(e.target.value)} placeholder="xxxx xxxx xxxx xxxx xxxx xxxx" autoComplete="new-password" /></Field>
          <ol className="list-decimal space-y-1 rounded-xl bg-muted/70 p-3 pl-7 text-xs text-muted-foreground">
            <li>In WordPress, open <strong className="text-foreground">Users → Profile</strong>.</li>
            <li>Scroll to <strong className="text-foreground">Application Passwords</strong>, type “AmarSocialChat” and click <strong className="text-foreground">Add New Application Password</strong>.</li>
            <li>Copy the password shown (it appears once) and paste it above. It’s not your normal login password.</li>
          </ol>
          <div className="flex items-start gap-2.5 text-xs text-muted-foreground"><Lock className="mt-0.5 size-4 shrink-0" />The password is encrypted and you can revoke it in WordPress at any time.</div>
          <p className="text-xs text-muted-foreground">
            Using Yoast SEO or Rank Math? Install our free <a href="/amarsocial-connector.zip" download className="font-medium text-[#2b6cb0] hover:underline dark:text-accent">connector plugin</a> (Plugins → Add New → Upload) so the SEO title, description and focus keyword are filled in for you.
          </p>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={connect} loading={busy} disabled={!url || !username || !appPassword}>Connect website</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
