import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { RadioCards, Select, Slider } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Field, Input } from '@/components/ui/primitives'
import { useList } from '@/data/hooks'
import { LANGUAGES, TEMPLATES, toneExample, toneLabel, type AgentTemplate } from './lib'
import { EmojiPicker } from './parts'
import { useAgentActions } from './useAgentActions'

export function CreateAgentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate()
  const teams = useList('teams')
  const { create, busy } = useAgentActions()
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState('🤖')
  const [template, setTemplate] = useState<AgentTemplate>('sales')
  const [language, setLanguage] = useState('English (Australia)')
  const [tone, setTone] = useState(65)
  const [teamId, setTeamId] = useState<string>('')

  const submit = async () => {
    const team = (teams.data ?? []).find((t) => t.id === teamId) ?? teams.data?.[0]
    const agent = await create({ name: name.trim(), avatar, template, language, tone, teamId: team?.id ?? null, teamName: team?.name ?? 'Team' }).catch(() => null)
    if (agent) {
      onOpenChange(false)
      setName('')
      navigate(agent.id)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Create an AI agent" description="Start with a template. You can change everything later." size="lg">
        <DialogBody>
          <div className="flex items-end gap-4">
            <EmojiPicker value={avatar} onChange={setAvatar} />
            <Field label="Agent name" className="flex-1" htmlFor="agent-name">
              <Input id="agent-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Mia — Bookings Assistant" onKeyDown={(e) => e.key === 'Enter' && name.trim() && submit()} />
            </Field>
          </div>
          <Field label="Template">
            <RadioCards options={TEMPLATES} value={template} onChange={setTemplate} className="sm:grid-cols-3" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Language">
              <Select value={language} onValueChange={setLanguage} options={LANGUAGES} />
            </Field>
            <Field label="Hand off to" hint="Used when the agent needs a human.">
              <Select value={teamId || teams.data?.[0]?.id} onValueChange={setTeamId} options={(teams.data ?? []).map((t) => ({ value: t.id, label: t.name }))} placeholder="Choose a team" />
            </Field>
          </div>
          <Field label={<span className="flex justify-between"><span>Tone</span><span className="text-muted-foreground">{toneLabel(tone)}</span></span>}>
            <Slider value={[tone]} min={0} max={100} step={5} onValueChange={([v]) => setTone(v)} aria-label="Tone" />
            <p className="rounded-xl bg-muted/70 px-3 py-2 text-sm italic text-muted-foreground">“{toneExample(tone)}”</p>
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="gradient" onClick={submit} disabled={!name.trim()} loading={busy === 'create'}>Create agent</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
