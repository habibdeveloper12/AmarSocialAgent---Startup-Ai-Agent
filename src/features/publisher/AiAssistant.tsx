// AI writing assistant: caption from a topic, rewrites, hashtags and translation via the `ai-write` handler.

import { AnimatePresence, motion } from 'framer-motion'
import { Briefcase, Hash, Languages, Lightbulb, Replace, Scissors, Smile, Sparkles, TextCursorInput, Wand2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/form-controls'
import { Card, Input } from '@/components/ui/primitives'
import { useInvoke } from '@/data/hooks'
import { cn } from '@/lib/utils'

type Mode = 'caption' | 'rewrite professional' | 'rewrite friendly' | 'rewrite short' | 'hashtags' | 'translate'

const MODES: { value: Mode; label: string; icon: typeof Sparkles; needs: 'topic' | 'text' }[] = [
  { value: 'caption', label: 'Caption', icon: Lightbulb, needs: 'topic' },
  { value: 'rewrite professional', label: 'Professional', icon: Briefcase, needs: 'text' },
  { value: 'rewrite friendly', label: 'Friendly', icon: Smile, needs: 'text' },
  { value: 'rewrite short', label: 'Shorter', icon: Scissors, needs: 'text' },
  { value: 'hashtags', label: 'Hashtags', icon: Hash, needs: 'text' },
  { value: 'translate', label: 'Translate', icon: Languages, needs: 'text' },
]
const LANGUAGES = ['Spanish', 'French', 'Italian', 'Vietnamese', 'Mandarin', 'Arabic', 'Hindi', 'Greek', 'Korean', 'Japanese'].map((l) => ({ value: l, label: l }))

export function AiAssistant({ text, targetLabel, onInsert, onReplace, disabled }: { text: string; targetLabel: string; onInsert: (s: string) => void; onReplace: (s: string) => void; disabled?: boolean }) {
  const [mode, setMode] = useState<Mode>(text.trim() ? 'rewrite professional' : 'caption')
  const [topic, setTopic] = useState('')
  const [lang, setLang] = useState('Spanish')
  const [result, setResult] = useState<string | null>(null)
  const ai = useInvoke<{ text: string }>('ai-write')
  const def = MODES.find((m) => m.value === mode)!
  const input = def.needs === 'topic' ? topic : text
  const run = () => {
    const apiMode = mode === 'translate' ? `translate to ${lang}` : mode
    ai.mutate({ mode: apiMode, text: input }, { onSuccess: (r) => setResult(r.text) })
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 border-b border-border/70 bg-gradient-to-r from-primary-soft to-accent-soft px-4 py-2.5">
        <span className="flex size-7 items-center justify-center rounded-lg bg-brand-gradient text-dark"><Wand2 className="size-4" /></span>
        <div className="min-w-0">
          <div className="text-sm font-semibold">AI writing assistant</div>
          <div className="truncate text-[11px] text-muted-foreground">Working on: {targetLabel}</div>
        </div>
      </div>
      <div className="space-y-3 p-3">
        <div className="grid grid-cols-3 gap-1.5">
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => { setMode(m.value); setResult(null) }}
              aria-pressed={mode === m.value}
              className={cn('flex flex-col items-center gap-1 rounded-lg border px-1.5 py-2 text-[11.5px] font-medium transition', mode === m.value ? 'border-primary bg-primary-soft text-foreground' : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground')}
            >
              <m.icon className="size-4" />
              {m.label}
            </button>
          ))}
        </div>
        {def.needs === 'topic' ? (
          <Input value={topic} onChange={(e) => setTopic(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && topic.trim() && run()} placeholder="Topic, e.g. new Saturday opening hours" aria-label="Caption topic" />
        ) : mode === 'translate' ? (
          <Select aria-label="Language" value={lang} onValueChange={setLang} options={LANGUAGES} />
        ) : (
          <p className="text-xs text-muted-foreground">{text.trim() ? `Uses your current ${targetLabel.toLowerCase()} text (${text.length} characters).` : 'Write something first, or switch to Caption to start from a topic.'}</p>
        )}
        <Button type="button" variant="gradient" size="sm" className="w-full" disabled={disabled || !input.trim()} loading={ai.isPending} onClick={run}>
          <Sparkles /> {def.needs === 'topic' ? 'Write caption' : mode === 'translate' ? `Translate to ${lang}` : mode === 'hashtags' ? 'Suggest hashtags' : 'Rewrite'}
        </Button>
        <AnimatePresence>
          {result && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <div className="rounded-xl border border-accent/40 bg-accent-soft/60 p-3">
                <p className="whitespace-pre-wrap text-[13px] leading-relaxed">{result}</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <Button type="button" size="sm" variant="outline" onClick={() => { onInsert(result); setResult(null) }}><TextCursorInput /> Insert</Button>
                  <Button type="button" size="sm" onClick={() => { onReplace(result); setResult(null) }}><Replace /> Replace</Button>
                  <Button type="button" size="sm" variant="ghost" onClick={run} disabled={ai.isPending}>Try again</Button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Card>
  )
}
