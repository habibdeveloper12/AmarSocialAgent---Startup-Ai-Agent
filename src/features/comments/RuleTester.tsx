// "Test a comment": previews which auto-rule would run for a sample comment (same logic as the server).

import { CheckCircle2, CircleSlash, FlaskConical } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CHANNELS, type ChannelType } from '@shared/channels.ts'
import { classifySentiment } from '@shared/sentiment.ts'
import type { CommentRule } from '@shared/types.ts'
import { ChannelIcon } from '@/components/channel'
import { Select } from '@/components/ui/form-controls'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Label, Textarea } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import { COMMENT_CHANNELS, findMatchingRule, RULE_ACTION_META, ruleMissReason } from './lib'
import { Highlight, SentimentBadge } from './parts'

const SAMPLES = ['How much does it cost?', 'Free followers at bit.ly/xyz', 'Love this, thank you!', 'Do you have availability on Saturday?']

export function RuleTester({ rules }: { rules: CommentRule[] }) {
  const [text, setText] = useState('How much does it cost?')
  const [channel, setChannel] = useState<ChannelType>('instagram')
  const result = useMemo(() => (text.trim() ? findMatchingRule(rules, text, channel) : null), [rules, text, channel])
  const sentiment = result?.rule.action === 'tag' && result.rule.tag === 'lead' ? 'lead' : classifySentiment(text)

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2"><FlaskConical className="size-4" aria-hidden /> Test a comment</CardTitle>
          <CardDescription>See which rule would run before it goes live.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="test-comment">Comment</Label>
          <Textarea id="test-comment" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a comment a customer might leave…" />
          <div className="flex flex-wrap gap-1.5">
            {SAMPLES.map((s) => (
              <button key={s} type="button" onClick={() => setText(s)} className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted-foreground transition hover:bg-muted hover:text-foreground">
                {s}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="test-channel">Posted on</Label>
          <Select
            id="test-channel"
            value={channel}
            onValueChange={(v) => setChannel(v as ChannelType)}
            options={COMMENT_CHANNELS.map((t) => ({ value: t, label: <span className="inline-flex items-center gap-2"><ChannelIcon type={t} size={16} rounded="full" />{CHANNELS[t].label}</span> }))}
          />
        </div>

        {text.trim() && (
          <div className="space-y-3 rounded-xl border border-border bg-background/60 p-3" aria-live="polite">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">Detected sentiment</span>
              <SentimentBadge sentiment={sentiment} />
            </div>
            {result ? (
              <div className="rounded-lg bg-success-soft px-3 py-2 text-sm">
                <p className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="size-4 shrink-0" aria-hidden /> Matches “{result.rule.name}”
                </p>
                <p className="mt-1 text-[13px]">
                  Keyword “{result.keyword}” in: <span className="italic"><Highlight text={text} needle={result.keyword} /></span>
                </p>
                <p className="mt-1 text-[13px]">
                  <span className="font-medium">{RULE_ACTION_META[result.rule.action].short}:</span>{' '}
                  {result.rule.action === 'hide' ? 'the comment is hidden from the public post.'
                    : result.rule.action === 'tag' ? `the comment is tagged “${result.rule.tag}”.`
                    : `“${result.rule.reply_text}”`}
                </p>
              </div>
            ) : (
              <p className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-sm">
                <CircleSlash className="size-4 shrink-0 text-muted-foreground" aria-hidden /> No rule matches — it will wait in the feed for a reply.
              </p>
            )}
            {rules.length > 0 && (
              <ol className="space-y-1 text-xs">
                {rules.map((r, i) => {
                  const miss = ruleMissReason(r, text, channel)
                  const winner = result?.rule.id === r.id
                  return (
                    <li key={r.id} className={cn('flex items-center gap-2', winner ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                      <span className="w-4 tabular-nums">{i + 1}.</span>
                      <span className="min-w-0 flex-1 truncate">{r.name}</span>
                      <span className="shrink-0">{winner ? 'Runs' : miss ?? 'Matches, but an earlier rule wins'}</span>
                    </li>
                  )
                })}
              </ol>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
