// Voice preview using the browser Web Speech API (speechSynthesis), with a graceful fallback
// when the browser has no speech support or no voices installed.

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { langTag, voiceById } from './lib'

const supported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance !== 'undefined'

const FEMALE = /female|woman|karen|catherine|samantha|zira|hazel|susan|serena|victoria|moira|tessa|fiona|veena|natasha|aria|jenny|sonia|libby|clara/i
const MALE = /male|man|lee|james|daniel|david|mark|george|alex|fred|oliver|rishi|william|guy|ryan|thomas|liam/i

function pickVoice(voices: SpeechSynthesisVoice[], tag: string, gender: 'female' | 'male' | undefined) {
  const lang = tag.toLowerCase()
  const base = lang.split('-')[0]
  const exact = voices.filter((v) => v.lang.toLowerCase().replace('_', '-') === lang)
  const family = voices.filter((v) => v.lang.toLowerCase().startsWith(base))
  const pool = exact.length ? exact : family
  if (!pool.length) return undefined
  const re = gender === 'male' ? MALE : FEMALE
  return pool.find((v) => re.test(v.name)) ?? pool[0]
}

export function useSpeechPreview() {
  const [speaking, setSpeaking] = useState(false)
  const utter = useRef<SpeechSynthesisUtterance | null>(null)
  const canSpeak = supported()

  useEffect(() => {
    if (!canSpeak) return
    // Some browsers load voices lazily; touching getVoices() triggers the load.
    window.speechSynthesis.getVoices()
    return () => window.speechSynthesis.cancel()
  }, [canSpeak])

  const stop = useCallback(() => {
    if (canSpeak) window.speechSynthesis.cancel()
    setSpeaking(false)
  }, [canSpeak])

  const speak = useCallback((text: string, opts: { voiceId: string; language: string; accent: string; speed: number }) => {
    if (!text.trim()) return
    if (!canSpeak) {
      toast.info('Audio preview isn’t available in this browser', { description: `“${text}”` })
      return
    }
    const synth = window.speechSynthesis
    synth.cancel()
    const voice = voiceById(opts.voiceId)
    const tag = langTag(opts.language, opts.accent)
    const u = new SpeechSynthesisUtterance(text)
    u.lang = tag
    u.rate = Math.max(0.5, Math.min(2, opts.speed))
    u.pitch = voice?.pitch ?? 1
    const match = pickVoice(synth.getVoices(), tag, voice?.gender)
    if (match) u.voice = match
    u.onend = () => setSpeaking(false)
    u.onerror = (ev) => {
      setSpeaking(false)
      if (ev.error !== 'interrupted' && ev.error !== 'canceled') toast.info('Couldn’t play the preview', { description: 'Your device may not have a speech voice installed.' })
    }
    utter.current = u
    setSpeaking(true)
    synth.speak(u)
  }, [canSpeak])

  return { speak, stop, speaking, canSpeak }
}
