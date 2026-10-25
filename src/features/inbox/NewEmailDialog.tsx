// Start a brand-new email to any address from a connected inbox.
import { useQueryClient } from '@tanstack/react-query'
import { Mail, Send } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { f } from '@shared/db.ts'
import { useWorkspace } from '@/app/session'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter, Tooltip } from '@/components/ui/overlays'
import { Field, Input, Textarea } from '@/components/ui/primitives'
import { DATA_MODE } from '@/data/backend'
import { useList } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'

export function NewEmailButton() {
  const { can, backend, workspaceId } = useWorkspace()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const inboxes = useList('channels', { filters: [f.eq('type', 'email'), f.neq('status', 'disconnected')] })
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  if (DATA_MODE !== 'supabase' || !inboxes.data?.length) return null
  const allowed = can('inbox.reply')
  const channelId = from || inboxes.data[0].id

  const send = async () => {
    setBusy(true)
    try {
      const r = await backend.invoke<{ conversationId: string }>('email', { step: 'compose', workspaceId, channelId, to, subject, body })
      await qc.invalidateQueries({ queryKey: ['conversations'] })
      toast.success(`Email sent to ${to}`)
      setOpen(false)
      setTo(''); setSubject(''); setBody('')
      navigate(`/inbox/${r.conversationId}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Couldn’t send the email', { duration: 10000 })
    } finally {
      setBusy(false)
    }
  }

  const btn = <Button size="sm" variant="soft" disabled={!allowed} onClick={() => setOpen(true)}><Mail /> New email</Button>
  return (
    <>
      {allowed ? btn : <Tooltip content={permissionHint('inbox.reply')}><span tabIndex={0}>{btn}</span></Tooltip>}
      <Dialog open={open} onOpenChange={(v) => !busy && setOpen(v)}>
        <DialogContent size="md" title="New email" description="Sent from your connected inbox. Replies come back into this conversation.">
          <DialogBody>
            {inboxes.data.length > 1 && <Field label="From"><Select value={channelId} onValueChange={setFrom} aria-label="From inbox" options={inboxes.data.map((c) => ({ value: c.id, label: c.external_id }))} /></Field>}
            {inboxes.data.length === 1 && <p className="text-sm text-muted-foreground">From <strong className="text-foreground">{inboxes.data[0].external_id}</strong></p>}
            <Field label="To" htmlFor="ne-to"><Input id="ne-to" type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="customer@example.com" autoComplete="off" /></Field>
            <Field label="Subject" htmlFor="ne-subject"><Input id="ne-subject" value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
            <Field label="Message" htmlFor="ne-body"><Textarea id="ne-body" value={body} onChange={(e) => setBody(e.target.value)} className="min-h-40" /></Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={send} loading={busy} disabled={!to.includes('@') || !subject.trim() || !body.trim()}><Send /> Send</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
