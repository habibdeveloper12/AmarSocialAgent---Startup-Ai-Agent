import { Mail } from 'lucide-react'
import { useState } from 'react'
import type * as React from 'react'
import { toast } from 'sonner'
import type { Role } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useInvoke } from '@/data/hooks'
import { Button } from '@/components/ui/button'
import { RadioCards } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Field, Input } from '@/components/ui/primitives'
import { ROLES } from '@/lib/permissions'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function InviteDialog({ open, onOpenChange, existingEmails }: { open: boolean; onOpenChange: (v: boolean) => void; existingEmails: string[] }) {
  const { role: myRole } = useWorkspace()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('agent')
  const invite = useInvoke('team', { invalidate: ['workspace_members', 'profiles', 'audit_logs'] })
  const clean = email.trim().toLowerCase()
  const duplicate = existingEmails.includes(clean)
  const valid = EMAIL_RE.test(clean) && !duplicate

  const close = (v: boolean) => {
    onOpenChange(v)
    if (!v) {
      setEmail('')
      setRole('agent')
    }
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!valid) return
    // The `team` handler creates the auth user + profile (service role) and the pending membership.
    invite.mutate(
      { action: 'invite', email: clean, role },
      {
        onSuccess: () => {
          toast.success(`Invitation sent to ${clean}`, { description: 'They’ll get an email with a link to join this workspace.' })
          close(false)
        },
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent title="Invite a team member" description="They’ll receive an email invitation to join this workspace." size="md">
        <form onSubmit={submit}>
          <DialogBody>
            <Field label="Email address" htmlFor="invite-email" hint={duplicate ? 'This person is already a member or has a pending invite.' : undefined}>
              <Input id="invite-email" type="email" autoFocus placeholder="name@company.com.au" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={duplicate} />
            </Field>
            <div className="space-y-1.5">
              <div className="text-[13px] font-medium">Role</div>
              <RadioCards
                value={role}
                onChange={setRole}
                options={ROLES.map((r) => ({ value: r.value, label: r.label, description: r.description, disabled: r.value === 'owner' && myRole !== 'owner' }))}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => close(false)}>Cancel</Button>
            <Button type="submit" disabled={!valid} loading={invite.isPending}><Mail /> Send invite</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
