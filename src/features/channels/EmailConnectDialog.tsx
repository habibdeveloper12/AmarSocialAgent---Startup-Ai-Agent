// Connect any mailbox over IMAP/SMTP (Hostinger, Gmail app password, Zoho, Yahoo, GoDaddy, cPanel, custom).
import { useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, ChevronDown, Lock } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { Channel } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { ChannelIcon } from '@/components/channel'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Field, Input } from '@/components/ui/primitives'

const PRESETS: Record<string, { label: string; imap: string; smtp: string; hint?: string }> = {
  hostinger: { label: 'Hostinger email', imap: 'imap.hostinger.com', smtp: 'smtp.hostinger.com' },
  gmail: { label: 'Gmail / Google Workspace', imap: 'imap.gmail.com', smtp: 'smtp.gmail.com', hint: 'Use an app password: Google Account → Security → 2-Step Verification → App passwords.' },
  zoho: { label: 'Zoho Mail', imap: 'imap.zoho.com', smtp: 'smtp.zoho.com' },
  zoho_au: { label: 'Zoho Mail (Australia)', imap: 'imap.zoho.com.au', smtp: 'smtp.zoho.com.au' },
  yahoo: { label: 'Yahoo Mail', imap: 'imap.mail.yahoo.com', smtp: 'smtp.mail.yahoo.com', hint: 'Use an app password: Yahoo Account Security → Generate app password.' },
  godaddy: { label: 'GoDaddy email', imap: 'imap.secureserver.net', smtp: 'smtpout.secureserver.net' },
  cpanel: { label: 'cPanel / other host', imap: '', smtp: '', hint: 'Usually mail.yourdomain.com for both. Check your host’s email settings page.' },
}

export function EmailConnectDialog({ open, onOpenChange, channel }: { open: boolean; onOpenChange: (v: boolean) => void; channel?: Channel | null }) {
  const { backend, workspace } = useWorkspace()
  const qc = useQueryClient()
  const [preset, setPreset] = useState('hostinger')
  const [email, setEmail] = useState(channel?.external_id ?? '')
  const [fromName, setFromName] = useState(channel?.name && channel.name !== channel.external_id ? channel.name : workspace.name)
  const [password, setPassword] = useState('')
  const [advanced, setAdvanced] = useState(false)
  const [imapHost, setImapHost] = useState(PRESETS.hostinger.imap)
  const [smtpHost, setSmtpHost] = useState(PRESETS.hostinger.smtp)
  const [imapPort, setImapPort] = useState('993')
  const [smtpPort, setSmtpPort] = useState('465')
  const [username, setUsername] = useState('')
  const [busy, setBusy] = useState<'test' | 'connect' | null>(null)
  const [tested, setTested] = useState(false)

  const choose = (p: string) => {
    setPreset(p)
    setImapHost(PRESETS[p].imap)
    setSmtpHost(PRESETS[p].smtp)
    setTested(false)
    if (p === 'cpanel') {
      setAdvanced(true)
      const domain = email.split('@')[1]
      if (domain) { setImapHost(`mail.${domain}`); setSmtpHost(`mail.${domain}`) }
    }
  }

  const account = { email, fromName, password, imapHost, imapPort, smtpHost, smtpPort, username }
  const run = async (step: 'test' | 'connect') => {
    setBusy(step)
    try {
      await backend.invoke('email', { step, workspaceId: workspace.id, account })
      if (step === 'test') {
        setTested(true)
        toast.success('Receiving and sending both work')
      } else {
        await qc.invalidateQueries({ queryKey: ['channels'] })
        toast.success(`${email} connected`, { description: 'New emails will appear in your inbox within 2 minutes.' })
        onOpenChange(false)
      }
    } catch (e) {
      setTested(false)
      toast.error(e instanceof Error ? e.message : 'Couldn’t connect', { duration: 10000 })
    } finally {
      setBusy(null)
    }
  }

  const ready = email.includes('@') && password && imapHost && smtpHost
  const hint = PRESETS[preset].hint

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md" title={<span className="flex items-center gap-2.5"><ChannelIcon type="email" size={28} />{channel ? 'Reconnect email inbox' : 'Connect an email inbox'}</span>} description="Emails arrive in your unified inbox and you reply from your own address.">
        <DialogBody>
          <Field label="Email provider">
            <Select value={preset} onValueChange={choose} aria-label="Email provider" options={Object.entries(PRESETS).map(([value, p]) => ({ value, label: p.label }))} />
          </Field>
          {hint && <p className="-mt-2 text-xs text-muted-foreground">{hint}</p>}
          <Field label="Email address" htmlFor="em-addr"><Input id="em-addr" type="email" value={email} onChange={(e) => { setEmail(e.target.value); setTested(false) }} placeholder="hello@yourbusiness.com.au" autoComplete="off" /></Field>
          <Field label="Sender name" hint="Shown to customers as the “From” name." htmlFor="em-name"><Input id="em-name" value={fromName} onChange={(e) => setFromName(e.target.value)} /></Field>
          <Field label={preset === 'gmail' || preset === 'yahoo' ? 'App password' : 'Password'} htmlFor="em-pass"><Input id="em-pass" type="password" value={password} onChange={(e) => { setPassword(e.target.value); setTested(false) }} autoComplete="new-password" /></Field>

          <button type="button" onClick={() => setAdvanced((v) => !v)} className="flex items-center gap-1 text-xs font-medium text-[#2b6cb0] hover:underline dark:text-accent">
            <ChevronDown className={`size-3.5 transition ${advanced ? 'rotate-180' : ''}`} /> Server settings
          </button>
          {advanced && (
            <div className="grid grid-cols-[1fr_88px] gap-3">
              <Field label="Incoming (IMAP) server" htmlFor="em-imap"><Input id="em-imap" value={imapHost} onChange={(e) => setImapHost(e.target.value)} /></Field>
              <Field label="Port" htmlFor="em-imap-port"><Input id="em-imap-port" value={imapPort} onChange={(e) => setImapPort(e.target.value)} inputMode="numeric" /></Field>
              <Field label="Outgoing (SMTP) server" htmlFor="em-smtp"><Input id="em-smtp" value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} /></Field>
              <Field label="Port" hint="SSL" htmlFor="em-smtp-port"><Input id="em-smtp-port" value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} inputMode="numeric" /></Field>
              <div className="col-span-2"><Field label="Username" hint="Leave blank if it’s your email address." htmlFor="em-user"><Input id="em-user" value={username} onChange={(e) => setUsername(e.target.value)} /></Field></div>
            </div>
          )}

          <div className="flex items-start gap-2.5 rounded-xl bg-muted/70 p-3 text-xs text-muted-foreground">
            <Lock className="mt-0.5 size-4 shrink-0" />
            Your password is encrypted and only used by our server to read and send mail for this inbox. It’s never shown again.
          </div>
          {tested && <p className="flex items-center gap-1.5 text-sm font-medium text-[#1f6e4a] dark:text-[#7fd8ad]"><CheckCircle2 className="size-4" /> Connection works — click Connect to finish.</p>}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="outline" onClick={() => run('test')} loading={busy === 'test'} disabled={!ready || !!busy}>Test connection</Button>
          <Button onClick={() => run('connect')} loading={busy === 'connect'} disabled={!ready || !!busy}>Connect</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
