// Blog autopilot: content calendar (days + time), topic queue with AI ideas, approve-or-auto mode, Telegram link.
import { useQueryClient } from '@tanstack/react-query'
import { Bot, Lightbulb, Send } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { Channel } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { Button } from '@/components/ui/button'
import { Select, Segmented, Switch } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Field, Textarea } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
type Ap = { enabled: boolean; mode: 'approve' | 'auto'; days: number[]; hour: number; words: number; tone: string; topics: string[]; auto_social: boolean }

export function AutopilotDialog({ site, open, onOpenChange }: { site: Channel; open: boolean; onOpenChange: (v: boolean) => void }) {
  const { backend, workspaceId, can } = useWorkspace()
  const qc = useQueryClient()
  const saved = (site.settings as { autopilot?: Ap }).autopilot
  const [ap, setAp] = useState<Ap>({ enabled: false, mode: 'approve', days: [1, 4], hour: 9, words: 1200, tone: 'friendly and expert', topics: [], auto_social: true, ...saved })
  const [topicsText, setTopicsText] = useState((saved?.topics ?? []).join('\n'))
  const [busy, setBusy] = useState<string | null>(null)
  const [tgCode, setTgCode] = useState<{ code: string; bot: string | null } | null>(null)
  const linked = !!(site.settings as { autopilot_telegram_chat?: string }).autopilot_telegram_chat
  const canManage = can('ai.manage')
  const set = (p: Partial<Ap>) => setAp((x) => ({ ...x, ...p }))

  const call = async <T,>(label: string, body: Record<string, unknown>) => {
    setBusy(label)
    try {
      return await backend.invoke<T>('wordpress', { workspaceId, channelId: site.id, ...body })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Something went wrong')
      return null
    } finally {
      setBusy(null)
    }
  }
  const suggest = async () => {
    const r = await call<{ ideas: string[] }>('ideas', { step: 'ideas' })
    if (r?.ideas.length) setTopicsText((t) => [t.trim(), ...r.ideas].filter(Boolean).join('\n'))
  }
  const save = async () => {
    const r = await call('save', { step: 'autopilot-settings', autopilot: { ...ap, topics: topicsText.split('\n').map((t) => t.trim()).filter(Boolean) } })
    if (r) {
      await qc.invalidateQueries({ queryKey: ['channels'] })
      toast.success(ap.enabled ? 'Autopilot is on' : 'Autopilot settings saved')
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" title={<span className="flex items-center gap-2"><Bot className="size-5" /> Blog autopilot — {site.name}</span>} description="The AI writes articles on your schedule from your topic list (or its own ideas), then publishes them or waits for your approval.">
        <fieldset disabled={!canManage} className="contents">
          <DialogBody>
            <label className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
              <span><span className="block text-sm font-semibold">Autopilot</span><span className="text-xs text-muted-foreground">Write new articles automatically on the days below.</span></span>
              <Switch checked={ap.enabled} onCheckedChange={(v) => set({ enabled: v })} aria-label="Autopilot on or off" />
            </label>
            <Field label="When an article is ready">
              <Segmented value={ap.mode} onChange={(v) => set({ mode: v as Ap['mode'] })} options={[{ value: 'approve', label: 'Ask me to approve' }, { value: 'auto', label: 'Publish automatically' }]} />
            </Field>
            {ap.mode === 'auto' && <p className="-mt-2 text-xs text-muted-foreground">Articles scoring under 60 for SEO are kept as drafts for you to check.</p>}
            <Field label="Days">
              <div className="flex flex-wrap gap-1.5">
                {DAYS.map((d, i) => (
                  <button key={d} type="button" aria-pressed={ap.days.includes(i)} onClick={() => set({ days: ap.days.includes(i) ? ap.days.filter((x) => x !== i) : [...ap.days, i].sort() })}
                    className={cn('rounded-lg border px-3 py-1.5 text-sm transition', ap.days.includes(i) ? 'border-primary bg-primary-soft font-semibold' : 'border-border text-muted-foreground hover:bg-muted')}>{d}</button>
                ))}
              </div>
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Time"><Select value={String(ap.hour)} onValueChange={(v) => set({ hour: Number(v) })} aria-label="Time" options={Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: `${h % 12 || 12}:00 ${h < 12 ? 'am' : 'pm'}` }))} /></Field>
              <Field label="Length"><Select value={String(ap.words)} onValueChange={(v) => set({ words: Number(v) })} aria-label="Length" options={[{ value: '800', label: '~800 words' }, { value: '1200', label: '~1,200 words' }, { value: '1800', label: '~1,800 words' }]} /></Field>
              <Field label="Tone"><Select value={ap.tone} onValueChange={(v) => set({ tone: v })} aria-label="Tone" options={['friendly and expert', 'professional', 'casual and conversational', 'authoritative'].map((t) => ({ value: t, label: t[0].toUpperCase() + t.slice(1) }))} /></Field>
            </div>
            <Field label="Topic queue" hint="One per line, written in order. When it’s empty, the AI picks topics that fit your business and avoid what you’ve already covered.">
              <Textarea value={topicsText} onChange={(e) => setTopicsText(e.target.value)} className="min-h-32" placeholder={'How much does a solar battery cost in Sydney?\n5 signs your roof needs repair before winter'} />
            </Field>
            <Button type="button" variant="outline" size="sm" loading={busy === 'ideas'} onClick={suggest}><Lightbulb /> Suggest 10 topics</Button>
            <label className="flex items-center justify-between gap-3">
              <span className="text-sm">Draft a Facebook/Instagram post for each new article</span>
              <Switch checked={ap.auto_social} onCheckedChange={(v) => set({ auto_social: v })} aria-label="Draft social posts for new articles" />
            </label>
            <div className="rounded-xl bg-muted/70 p-3 text-sm">
              <div className="flex items-center gap-1.5 font-semibold"><Send className="size-4" /> Telegram</div>
              <p className="mt-1 text-xs text-muted-foreground">{linked ? 'A Telegram chat is linked: you’ll get a message for each article, with Publish / Skip buttons, and can send “blog: topic” to request one.' : 'Get a message for each article with Publish / Skip buttons, and request articles by sending “blog: topic”.'}</p>
              {tgCode ? (
                <p className="mt-2 text-xs">Open {tgCode.bot ? <a className="font-medium text-[#2b6cb0] hover:underline dark:text-accent" href={`https://t.me/${tgCode.bot}`} target="_blank" rel="noreferrer">@{tgCode.bot}</a> : 'the bot'} in Telegram and send: <code className="rounded bg-surface px-1.5 py-0.5 font-semibold">/link {tgCode.code}</code></p>
              ) : (
                <Button type="button" size="sm" variant="ghost" className="mt-1" loading={busy === 'tg'} onClick={async () => { const r = await call<{ code: string; bot: string | null }>('tg', { step: 'telegram-code' }); if (r) setTgCode(r) }}>{linked ? 'Link another chat' : 'Link Telegram'}</Button>
              )}
            </div>
          </DialogBody>
        </fieldset>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} loading={busy === 'save'} disabled={!canManage || (ap.enabled && !ap.days.length)}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
