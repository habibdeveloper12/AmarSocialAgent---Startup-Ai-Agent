// Mock call recording player: play/pause, seek on the waveform, playback speed.
// Demo recordings have no audio file, so playback is simulated against the call duration.

import { Download, Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { clock } from '../lib'

const BARS = 72

function waveform(seed: string) {
  let h = 0
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return Array.from({ length: BARS }, (_, i) => {
    h = (h * 1103515245 + 12345) >>> 0
    const env = 0.45 + 0.55 * Math.sin((i / BARS) * Math.PI)
    return Math.max(0.12, ((h % 1000) / 1000) * env)
  })
}

const SPEEDS = [1, 1.5, 2]

export function RecordingPlayer({ id, duration, position, onPosition }: { id: string; duration: number; position: number; onPosition: (sec: number) => void }) {
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const bars = useMemo(() => waveform(id), [id])
  const pos = useRef(position)
  useEffect(() => {
    pos.current = position
  }, [position])

  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    const t = setInterval(() => {
      const now = performance.now()
      const next = Math.min(duration, pos.current + ((now - last) / 1000) * speed)
      last = now
      onPosition(next)
      if (next >= duration) setPlaying(false)
    }, 100)
    return () => clearInterval(t)
  }, [playing, speed, duration, onPosition])

  const pct = duration ? position / duration : 0
  const seek = (sec: number) => onPosition(Math.max(0, Math.min(duration, sec)))

  return (
    <div className="rounded-xl border border-border/70 bg-surface p-3">
      {/* Real recordings are streamed from the telephony provider; demo mode has none. */}
      <audio preload="none" className="hidden" aria-hidden />
      <div className="flex items-center gap-3">
        <Button
          size="icon"
          variant="gradient"
          className="rounded-full"
          aria-label={playing ? 'Pause recording' : 'Play recording'}
          onClick={() => {
            if (!playing && position >= duration) onPosition(0)
            setPlaying((p) => !p)
          }}
        >
          {playing ? <Pause /> : <Play className="ml-0.5" />}
        </Button>
        <div
          role="slider"
          tabIndex={0}
          aria-label="Recording position"
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={Math.round(position)}
          aria-valuetext={`${clock(position)} of ${clock(duration)}`}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') { e.preventDefault(); seek(position + 5) }
            if (e.key === 'ArrowLeft') { e.preventDefault(); seek(position - 5) }
            if (e.key === ' ') { e.preventDefault(); setPlaying((p) => !p) }
          }}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            seek(((e.clientX - r.left) / r.width) * duration)
          }}
          className="flex h-10 min-w-0 flex-1 cursor-pointer items-center gap-0.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {bars.map((b, i) => (
            <span key={i} className={cn('flex-1 rounded-full transition-colors', i / BARS < pct ? 'bg-primary' : 'bg-border')} style={{ height: `${b * 100}%` }} />
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="tabular-nums">{clock(position)} / {clock(duration)}</span>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" aria-label="Restart recording" onClick={() => onPosition(0)}><RotateCcw /></Button>
          <Button variant="ghost" size="sm" aria-label={`Playback speed ${speed}×`} onClick={() => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length])} className="tabular-nums">{speed}×</Button>
          <Button variant="ghost" size="icon-sm" aria-label="Download recording" onClick={() => toast.info('Recordings download from your telephony provider once connected')}><Download /></Button>
        </div>
      </div>
    </div>
  )
}
