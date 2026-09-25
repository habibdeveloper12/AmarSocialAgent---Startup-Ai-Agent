import { AudioLines, Pause, Play } from 'lucide-react'
import type { VoiceAgent } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { Button } from '@/components/ui/button'
import { Select, Slider } from '@/components/ui/form-controls'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Input, Textarea } from '@/components/ui/primitives'
import { SaveBar } from '@/features/ai-agents/useDraft'
import { cn } from '@/lib/utils'
import { ACCENTS, LANGUAGES, voiceById } from '../lib'
import { useSpeechPreview } from '../useSpeech'
import { useVoiceDraft } from '../useVoiceDraft'
import { VoicePicker } from './VoicePicker'

const speedLabel = (s: number) => (s < 0.9 ? 'Slow' : s <= 1.1 ? 'Natural' : s <= 1.3 ? 'Brisk' : 'Fast')

export function VoiceSettingsTab({ agent }: { agent: VoiceAgent }) {
  const { can } = useWorkspace()
  const ro = !can('voice.manage')
  const { draft, set, dirty, save, discard, saving } = useVoiceDraft(agent, ['name', 'voice_id', 'language', 'accent', 'speed', 'personality', 'greeting', 'instructions'])
  const { speak, stop, speaking } = useSpeechPreview()
  const voice = voiceById(draft.voice_id)
  const playGreeting = () => (speaking ? stop() : speak(draft.greeting, { voiceId: draft.voice_id, language: draft.language, accent: draft.accent, speed: draft.speed }))

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-6">
        <Card>
          <CardHeader><div><CardTitle>Identity</CardTitle><CardDescription>An internal name and the personality callers hear.</CardDescription></div></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" htmlFor="v-name">
              <Input id="v-name" value={draft.name} disabled={ro} onChange={(e) => set('name', e.target.value)} />
            </Field>
            <Field label="Personality" hint="e.g. calm, warm and patient" htmlFor="v-pers">
              <Input id="v-pers" value={draft.personality} disabled={ro} onChange={(e) => set('personality', e.target.value)} />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><div><CardTitle>Voice</CardTitle><CardDescription>Press play to hear each voice read your greeting.</CardDescription></div></CardHeader>
          <CardContent className="space-y-5">
            <VoicePicker value={draft.voice_id} onChange={(v) => { set('voice_id', v); const nv = voiceById(v); if (nv && draft.language === 'English') set('accent', nv.accent) }} sample={draft.greeting} language={draft.language} accent={draft.accent} speed={draft.speed} disabled={ro} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Language">
                <Select value={draft.language} onValueChange={(v) => set('language', v)} options={LANGUAGES} disabled={ro} aria-label="Language" />
              </Field>
              <Field label="Accent" hint={draft.language === 'English' ? undefined : 'Accent applies to English calls.'}>
                <Select value={draft.accent} onValueChange={(v) => set('accent', v)} options={ACCENTS} disabled={ro || draft.language !== 'English'} aria-label="Accent" />
              </Field>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-medium text-muted-foreground">
                <span>Slower</span>
                <span className="text-foreground">Speaking speed · {draft.speed.toFixed(2)}× ({speedLabel(draft.speed)})</span>
                <span>Faster</span>
              </div>
              <Slider value={[draft.speed]} min={0.75} max={1.5} step={0.05} onValueChange={([v]) => set('speed', Math.round(v * 100) / 100)} disabled={ro} aria-label="Speaking speed" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><div><CardTitle>Behaviour</CardTitle><CardDescription>The greeting is spoken when the call connects. Instructions guide everything the agent says.</CardDescription></div></CardHeader>
          <CardContent className="space-y-4">
            <Field label="Greeting" htmlFor="v-greet">
              <Textarea id="v-greet" rows={2} value={draft.greeting} disabled={ro} onChange={(e) => set('greeting', e.target.value)} />
            </Field>
            <Field label="Instructions" hint="What to do, what never to say and when to transfer to a person." htmlFor="v-instr">
              <Textarea id="v-instr" rows={6} value={draft.instructions} disabled={ro} onChange={(e) => set('instructions', e.target.value)} />
            </Field>
          </CardContent>
        </Card>
        <SaveBar dirty={dirty} saving={saving} onSave={save} onDiscard={discard} disabled={ro || !draft.name.trim() || !draft.greeting.trim()} />
      </div>

      <div className="lg:sticky lg:top-24 lg:self-start">
        <Card className="overflow-hidden">
          <div className="border-b border-border/70 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Hear it</div>
          <div className="space-y-4 bg-muted/40 p-5 text-center">
            <button
              type="button"
              onClick={playGreeting}
              aria-label={speaking ? 'Stop greeting preview' : 'Play greeting preview'}
              className="mx-auto flex size-20 items-center justify-center rounded-full bg-brand-gradient text-dark shadow-lift transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {speaking ? <Pause className="size-8" /> : <Play className="ml-1 size-8" />}
            </button>
            <div className="flex h-8 items-end justify-center gap-1" aria-hidden>
              {Array.from({ length: 18 }, (_, i) => (
                <span
                  key={i}
                  className={cn('w-1 rounded-full bg-primary/70', speaking && 'animate-pulse')}
                  style={{ height: speaking ? `${20 + ((i * 37) % 80)}%` : '18%', animationDelay: `${(i % 6) * 90}ms`, transition: 'height 200ms' }}
                />
              ))}
            </div>
            <p className="text-sm italic">“{draft.greeting || '…'}”</p>
          </div>
          <div className="space-y-1 px-4 py-3 text-xs text-muted-foreground">
            <p className="flex items-center gap-1.5"><AudioLines className="size-3.5" /><span className="font-semibold text-foreground">{voice?.name ?? 'Voice'}</span> · {draft.accent} {draft.language} · {draft.speed.toFixed(2)}×</p>
            <p><span className="font-semibold text-foreground">Personality:</span> {draft.personality || '—'}</p>
            <p className="pt-1">Previews use your browser’s built-in speech voices, so they’ll sound a little different to real calls.</p>
          </div>
          <div className="border-t border-border/70 p-3">
            <Button variant="outline" size="sm" className="w-full" onClick={playGreeting}>{speaking ? <><Pause />Stop</> : <><Play />Play greeting</>}</Button>
          </div>
        </Card>
      </div>
    </div>
  )
}
