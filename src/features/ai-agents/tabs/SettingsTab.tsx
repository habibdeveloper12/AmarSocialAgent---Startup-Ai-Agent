import { AnimatePresence, motion } from 'framer-motion'
import type { AiAgent } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { Select, Slider } from '@/components/ui/form-controls'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Input, Textarea } from '@/components/ui/primitives'
import { LANGUAGES, toneExample, toneLabel } from '../lib'
import { AgentAvatar, EmojiPicker } from '../parts'
import { SaveBar, useAgentDraft } from '../useDraft'

export function SettingsTab({ agent }: { agent: AiAgent }) {
  const { can, workspace } = useWorkspace()
  const ro = !can('ai.manage')
  const { draft, set, dirty, save, discard, saving } = useAgentDraft(agent, ['name', 'avatar', 'personality', 'tone', 'language', 'greeting', 'instructions'])
  const example = toneExample(draft.tone, workspace.name)

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-6">
        <Card>
          <CardHeader><div><CardTitle>Identity</CardTitle><CardDescription>How the agent introduces itself to contacts.</CardDescription></div></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-end gap-4">
              <EmojiPicker value={draft.avatar} onChange={(v) => set('avatar', v)} disabled={ro} />
              <Field label="Name" className="flex-1" htmlFor="s-name">
                <Input id="s-name" value={draft.name} disabled={ro} onChange={(e) => set('name', e.target.value)} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Personality" hint="A few words: e.g. warm, patient and reassuring." htmlFor="s-pers">
                <Input id="s-pers" value={draft.personality} disabled={ro} onChange={(e) => set('personality', e.target.value)} />
              </Field>
              <Field label="Language">
                <Select value={draft.language} onValueChange={(v) => set('language', v)} options={LANGUAGES} disabled={ro} />
              </Field>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><div><CardTitle>Tone of voice</CardTitle><CardDescription>Slide between formal and friendly — the example updates as you go.</CardDescription></div></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex justify-between text-xs font-medium text-muted-foreground"><span>Formal</span><span className="text-foreground">{toneLabel(draft.tone)} · {draft.tone}</span><span>Friendly</span></div>
            <Slider value={[draft.tone]} min={0} max={100} step={1} onValueChange={([v]) => set('tone', v)} disabled={ro} aria-label="Tone" />
            <div className="min-h-[52px] rounded-xl bg-muted/70 px-4 py-3">
              <AnimatePresence mode="wait">
                <motion.p key={example} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }} className="text-sm italic">
                  “{example}”
                </motion.p>
              </AnimatePresence>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><div><CardTitle>Behaviour</CardTitle><CardDescription>The greeting opens every new conversation. Instructions guide every AI answer.</CardDescription></div></CardHeader>
          <CardContent className="space-y-4">
            <Field label="Greeting" htmlFor="s-greet">
              <Textarea id="s-greet" rows={2} value={draft.greeting} disabled={ro} onChange={(e) => set('greeting', e.target.value)} />
            </Field>
            <Field label="Instructions" hint="Rules the agent always follows. It only answers from the knowledge base and never invents prices." htmlFor="s-instr">
              <Textarea id="s-instr" rows={6} value={draft.instructions} disabled={ro} onChange={(e) => set('instructions', e.target.value)} />
            </Field>
          </CardContent>
        </Card>
        <SaveBar dirty={dirty} saving={saving} onSave={save} onDiscard={discard} disabled={ro || !draft.name.trim()} />
      </div>

      <div className="lg:sticky lg:top-24 lg:self-start">
        <Card className="overflow-hidden">
          <div className="border-b border-border/70 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Live preview</div>
          <div className="space-y-3 bg-muted/40 p-4">
            <div className="flex items-center gap-2.5">
              <AgentAvatar emoji={draft.avatar} size={36} />
              <div>
                <div className="text-sm font-semibold">{draft.name || 'Unnamed agent'}</div>
                <div className="text-[11px] text-muted-foreground">Typically replies instantly</div>
              </div>
            </div>
            <motion.div layout className="max-w-[90%] rounded-2xl rounded-tl-md bg-surface px-3.5 py-2.5 text-sm shadow-soft">{draft.greeting || '…'}</motion.div>
            <div className="ml-auto max-w-[80%] rounded-2xl rounded-tr-md bg-primary px-3.5 py-2.5 text-sm text-primary-foreground">Hi! What are your opening hours?</div>
            <motion.div layout className="max-w-[90%] rounded-2xl rounded-tl-md bg-surface px-3.5 py-2.5 text-sm shadow-soft">{example}</motion.div>
          </div>
          <div className="space-y-1 px-4 py-3 text-xs text-muted-foreground">
            <p><span className="font-semibold text-foreground">Personality:</span> {draft.personality || '—'}</p>
            <p><span className="font-semibold text-foreground">Language:</span> {draft.language}</p>
          </div>
        </Card>
      </div>
    </div>
  )
}
