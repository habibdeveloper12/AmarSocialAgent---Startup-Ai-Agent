import { Pause, Play } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { VOICES } from '../lib'
import { useSpeechPreview } from '../useSpeech'

/** Grid of voices; each has a play button that speaks `sample` with the browser's speech engine. */
export function VoicePicker({ value, onChange, sample, language, accent, speed, disabled }: { value: string; onChange: (id: string) => void; sample: string; language: string; accent?: string; speed: number; disabled?: boolean }) {
  const { speak, stop, speaking, canSpeak } = useSpeechPreview()
  const [playing, setPlaying] = useState<string | null>(null)
  const active = speaking ? playing : null

  return (
    <div>
      <div role="radiogroup" aria-label="Voice" className="grid gap-2 sm:grid-cols-2">
        {VOICES.map((v) => {
          const selected = v.id === value
          const isPlaying = active === v.id
          return (
            <div
              key={v.id}
              className={cn('flex items-center gap-3 rounded-xl border bg-surface p-3 transition', selected ? 'border-primary bg-primary-soft' : 'border-border hover:border-muted-foreground/50', disabled && 'opacity-60')}
            >
              <button
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={disabled}
                onClick={() => onChange(v.id)}
                className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-dark', v.gender === 'female' ? 'bg-secondary' : 'bg-accent')} aria-hidden>{v.name[0]}</span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{v.name} <span className="font-normal text-muted-foreground">· {v.accent}</span></span>
                  <span className="block truncate text-xs text-muted-foreground">{v.description}</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isPlaying) { stop(); setPlaying(null); return }
                  setPlaying(v.id)
                  speak(sample, { voiceId: v.id, language, accent: accent && v.id === value ? accent : v.accent, speed })
                }}
                aria-label={isPlaying ? `Stop ${v.name} preview` : `Play ${v.name} preview`}
                className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
              >
                {isPlaying ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
              </button>
            </div>
          )
        })}
      </div>
      {!canSpeak && <p className="mt-2 text-xs text-muted-foreground">Audio previews need a browser with speech support. Your choice still applies to real calls.</p>}
    </div>
  )
}
