import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Field, Input } from '@/components/ui/primitives'
import { useInvoke } from '@/data/hooks'
import { useWorkspace } from '../session'

const TIMEZONES = ['Australia/Sydney', 'Australia/Melbourne', 'Australia/Brisbane', 'Australia/Adelaide', 'Australia/Perth', 'Australia/Hobart', 'Australia/Darwin', 'Pacific/Auckland']

export function NewWorkspaceDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { agency, switchWorkspace } = useWorkspace()
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [industry, setIndustry] = useState('')
  const [tz, setTz] = useState('Australia/Sydney')
  const create = useInvoke<{ id: string }>('workspace-create', { success: 'Client workspace created' })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Add a client workspace" description="Each client gets their own channels, inbox, AI agents and data — fully isolated.">
        <DialogBody>
          <Field label="Business name" htmlFor="ws-name">
            <Input id="ws-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bondi Physio" autoFocus />
          </Field>
          <Field label="Industry" htmlFor="ws-ind">
            <Input id="ws-ind" value={industry} onChange={(e) => setIndustry(e.target.value)} placeholder="e.g. Physiotherapy clinic" />
          </Field>
          <Field label="Time zone">
            <Select value={tz} onValueChange={setTz} options={TIMEZONES.map((t) => ({ value: t, label: t.replace('_', ' ') }))} />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={!name.trim() || !agency}
            loading={create.isPending}
            onClick={() =>
              create.mutate(
                { agencyId: agency!.id, name: name.trim(), industry: industry.trim() || 'Business', timezone: tz },
                {
                  onSuccess: async (ws) => {
                    await qc.invalidateQueries({ queryKey: ['workspaces'] })
                    switchWorkspace(ws.id)
                    onOpenChange(false)
                    setName('')
                    setIndustry('')
                  },
                },
              )
            }
          >
            Create workspace
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
