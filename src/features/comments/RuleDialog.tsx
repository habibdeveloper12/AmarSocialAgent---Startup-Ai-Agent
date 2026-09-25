// Create / edit a comment auto-rule: keywords → action (auto reply, auto DM, tag, hide), limited to channel types.

import { Ban, Globe, Lock, Tag, X } from 'lucide-react'
import type * as React from 'react'
import { useState } from 'react'
import { CHANNELS, channelSupports, type ChannelType } from '@shared/channels.ts'
import type { CommentRule } from '@shared/types.ts'
import { ChannelIcon } from '@/components/channel'
import { Button } from '@/components/ui/button'
import { RadioCards, Switch } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Field, Input, Label, Textarea } from '@/components/ui/primitives'
import { useInsert, useUpdate } from '@/data/hooks'
import { cn } from '@/lib/utils'
import { COMMENT_CHANNELS, RULE_ACTIONS } from './lib'

const ACTION_ICONS: Record<CommentRule['action'], React.ReactNode> = {
  auto_reply: <Globe />,
  auto_dm: <Lock />,
  tag: <Tag />,
  hide: <Ban />,
}

type Draft = Pick<CommentRule, 'name' | 'keywords' | 'channel_types' | 'action' | 'reply_text' | 'tag' | 'enabled'>

const EMPTY: Draft = { name: '', keywords: [], channel_types: [], action: 'auto_reply', reply_text: '', tag: 'lead', enabled: true }

export function RuleDialog({ open, onOpenChange, rule, initialKeyword }: { open: boolean; onOpenChange: (o: boolean) => void; rule?: CommentRule | null; initialKeyword?: string }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" title={rule ? 'Edit auto-rule' : 'New auto-rule'} description="When a new comment contains any keyword, the first matching enabled rule runs.">
        {open && <RuleForm key={rule?.id ?? 'new'} rule={rule} initialKeyword={initialKeyword} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function RuleForm({ rule, initialKeyword, onClose }: { rule?: CommentRule | null; initialKeyword?: string; onClose: () => void }) {
  const [d, setD] = useState<Draft>(() =>
    rule
      ? { name: rule.name, keywords: rule.keywords, channel_types: rule.channel_types, action: rule.action, reply_text: rule.reply_text ?? '', tag: rule.tag ?? 'lead', enabled: rule.enabled }
      : { ...EMPTY, keywords: initialKeyword ? [initialKeyword] : [] },
  )
  const [kw, setKw] = useState('')
  const [touched, setTouched] = useState(false)
  const insert = useInsert('comment_rules', { success: 'Auto-rule created' })
  const update = useUpdate('comment_rules', { success: 'Auto-rule saved' })
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }))

  const addKeywords = (raw: string) => {
    const parts = raw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
    if (!parts.length) return
    set({ keywords: [...new Set([...d.keywords, ...parts])] })
    setKw('')
  }

  const needsText = d.action === 'auto_reply' || d.action === 'auto_dm'
  const errors = {
    name: !d.name.trim() ? 'Give the rule a name' : null,
    keywords: d.keywords.length === 0 && !kw.trim() ? 'Add at least one keyword' : null,
    reply: needsText && !d.reply_text?.trim() ? 'Write the message to send' : null,
    tag: d.action === 'tag' && !d.tag?.trim() ? 'Enter a tag' : null,
  }
  const valid = !Object.values(errors).some(Boolean)

  // Channels where this action can't run (e.g. auto DM on YouTube).
  const cap = d.action === 'auto_dm' ? 'can_send_dms' : d.action === 'auto_reply' ? 'can_reply_comments' : null
  const unsupported = cap ? (d.channel_types.length ? d.channel_types : COMMENT_CHANNELS).filter((t) => !channelSupports(t, cap)) : []

  const save = () => {
    setTouched(true)
    if (!valid) return
    const keywords = kw.trim() ? [...new Set([...d.keywords, ...kw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)])] : d.keywords
    const row: Partial<CommentRule> = {
      name: d.name.trim(),
      keywords,
      channel_types: d.channel_types,
      action: d.action,
      reply_text: needsText ? d.reply_text?.trim() ?? null : null,
      tag: d.action === 'tag' ? d.tag?.trim().toLowerCase() ?? null : null,
      enabled: d.enabled,
    }
    if (rule) update.mutate({ id: rule.id, patch: row }, { onSuccess: onClose })
    else insert.mutate({ ...row, match_count: 0 }, { onSuccess: onClose })
  }

  const toggleChannel = (t: ChannelType) => set({ channel_types: d.channel_types.includes(t) ? d.channel_types.filter((x) => x !== t) : [...d.channel_types, t] })

  return (
    <>
      <DialogBody>
        <Field label="Rule name" htmlFor="rule-name" hint={touched && errors.name ? <span className="text-danger">{errors.name}</span> : undefined}>
          <Input id="rule-name" value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Price enquiries → DM" autoFocus />
        </Field>

        <div className="space-y-1.5">
          <Label htmlFor="rule-kw">Keywords</Label>
          <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-[10px] border border-input bg-surface px-2 py-1.5 focus-within:outline-2 focus-within:outline-ring">
            {d.keywords.map((k) => (
              <span key={k} className="inline-flex items-center gap-1 rounded-full bg-primary-soft py-0.5 pl-2.5 pr-1 text-xs font-medium">
                {k}
                <button type="button" aria-label={`Remove keyword ${k}`} onClick={() => set({ keywords: d.keywords.filter((x) => x !== k) })} className="rounded-full p-0.5 hover:bg-primary/20">
                  <X className="size-3" />
                </button>
              </span>
            ))}
            <input
              id="rule-kw"
              value={kw}
              onChange={(e) => (e.target.value.includes(',') ? addKeywords(e.target.value) : setKw(e.target.value))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addKeywords(kw)
                } else if (e.key === 'Backspace' && !kw && d.keywords.length) set({ keywords: d.keywords.slice(0, -1) })
              }}
              onBlur={() => addKeywords(kw)}
              placeholder={d.keywords.length ? 'Add another…' : 'Type a keyword and press Enter'}
              className="min-w-32 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <p className="text-xs text-muted-foreground">{touched && errors.keywords ? <span className="text-danger">{errors.keywords}</span> : 'Matches anywhere in the comment, ignoring case. Separate with Enter or a comma.'}</p>
        </div>

        <div className="space-y-1.5">
          <Label>Then</Label>
          <RadioCards
            className="sm:grid-cols-2"
            value={d.action}
            onChange={(v) => set({ action: v })}
            options={RULE_ACTIONS.map((a) => ({ value: a.value, label: a.label, description: a.description, icon: ACTION_ICONS[a.value] }))}
          />
        </div>

        {needsText && (
          <Field
            label={d.action === 'auto_dm' ? 'Private message' : 'Public reply'}
            htmlFor="rule-text"
            hint={touched && errors.reply ? <span className="text-danger">{errors.reply}</span> : d.action === 'auto_dm' ? 'Sent as a DM and opens a conversation in the inbox.' : 'Posted under the comment as your page.'}
          >
            <Textarea id="rule-text" rows={3} value={d.reply_text ?? ''} onChange={(e) => set({ reply_text: e.target.value })} placeholder="Hi! Thanks for asking 😊 …" />
          </Field>
        )}

        {d.action === 'tag' && (
          <Field label="Tag" htmlFor="rule-tag" hint={touched && errors.tag ? <span className="text-danger">{errors.tag}</span> : 'Tagging as “lead” also marks the comment’s sentiment as Lead.'}>
            <Input id="rule-tag" value={d.tag ?? ''} onChange={(e) => set({ tag: e.target.value })} placeholder="lead" />
          </Field>
        )}

        <div className="space-y-1.5">
          <Label>Channels</Label>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Channels">
            <button
              type="button"
              aria-pressed={d.channel_types.length === 0}
              onClick={() => set({ channel_types: [] })}
              className={cn('rounded-full border px-3 py-1 text-[13px] font-medium transition', d.channel_types.length === 0 ? 'border-primary bg-primary-soft' : 'border-border text-muted-foreground hover:text-foreground')}
            >
              All channels
            </button>
            {COMMENT_CHANNELS.map((t) => {
              const on = d.channel_types.includes(t)
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleChannel(t)}
                  className={cn('inline-flex items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2.5 text-[13px] font-medium transition', on ? 'border-primary bg-primary-soft' : 'border-border text-muted-foreground hover:text-foreground')}
                >
                  <ChannelIcon type={t} size={20} rounded="full" />
                  {CHANNELS[t].shortLabel}
                </button>
              )
            })}
          </div>
          {unsupported.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Won’t work on {unsupported.map((t) => CHANNELS[t].shortLabel).join(', ')} — {d.action === 'auto_dm' ? 'these channels don’t allow private messages' : 'these channels don’t allow comment replies'}.
            </p>
          )}
        </div>

        <label className="flex items-center justify-between gap-3 rounded-xl bg-muted/60 px-3 py-2.5">
          <span>
            <span className="block text-sm font-medium">Enabled</span>
            <span className="text-xs text-muted-foreground">Paused rules are skipped for new comments.</span>
          </span>
          <Switch checked={d.enabled} onCheckedChange={(v) => set({ enabled: v })} aria-label="Rule enabled" />
        </label>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button onClick={save} loading={insert.isPending || update.isPending}>{rule ? 'Save rule' : 'Create rule'}</Button>
      </DialogFooter>
    </>
  )
}
