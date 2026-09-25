import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { nowIso } from '@shared/db.ts'
import type { VoiceAgent } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Field, Input } from '@/components/ui/primitives'
import { useInsert, useList } from '@/data/hooks'
import { newVoiceAgentRow, starterVoiceFlow, VOICES } from '../lib'
import { VoicePicker } from './VoicePicker'

export function CreateVoiceAgentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { workspace } = useWorkspace()
  const navigate = useNavigate()
  const ai = useList('ai_agents')
  const insert = useInsert('voice_agents', { success: 'Voice agent created' })
  const insertFlow = useInsert('voice_flows')
  const [name, setName] = useState('')
  const [voiceId, setVoiceId] = useState(VOICES[0].id)
  const [kb, setKb] = useState<string>('none')

  const create = async () => {
    const row = newVoiceAgentRow({ name: name.trim(), voiceId, businessName: workspace.name, knowledgeAgentId: kb === 'none' ? null : kb })
    const [agent] = (await insert.mutateAsync(row)) as VoiceAgent[]
    const flow = starterVoiceFlow(row.greeting ?? '')
    await insertFlow.mutateAsync({ voice_agent_id: agent.id, nodes: flow.nodes, edges: flow.edges, updated_at: nowIso() })
    onOpenChange(false)
    setName('')
    navigate(`/voice/agents/${agent.id}`)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Create a voice agent" description="Pick a name and voice — you can fine-tune the greeting, instructions and call flow next." size="lg">
        <DialogBody>
          <Field label="Name" htmlFor="va-name" hint="Callers won’t hear this. e.g. “Ava — Reception line”">
            <Input id="va-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ava — Reception line" />
          </Field>
          <Field label="Voice">
            <VoicePicker value={voiceId} onChange={setVoiceId} sample={`Hi, thanks for calling ${workspace.name}. How can I help?`} language="English" speed={1} />
          </Field>
          <Field label="Knowledge base" hint="Answers come from an AI sales agent’s knowledge base, so both stay in sync.">
            <Select value={kb} onValueChange={setKb} options={[{ value: 'none', label: 'No knowledge base' }, ...(ai.data ?? []).map((a) => ({ value: a.id, label: `${a.avatar} ${a.name}` }))]} />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="gradient" onClick={create} loading={insert.isPending || insertFlow.isPending} disabled={!name.trim()}>Create agent</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
