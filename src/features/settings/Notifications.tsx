import { AtSign, Bell, BellRing, CalendarClock, Headset, Mail, Megaphone, MessageSquare, PhoneMissed, Smartphone, TriangleAlert, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { f } from '@shared/db.ts'
import type { NotificationPrefs } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { useInsert, useList, useUpdate } from '@/data/hooks'
import { EmptyState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/form-controls'
import { Skeleton } from '@/components/ui/primitives'
import { SaveBar, SectionCard, useDraft } from './shared'

type Channel = 'in_app' | 'email' | 'slack' | 'push'
type Prefs = NotificationPrefs['prefs']

const CHANNELS: { key: Channel; label: string; icon: typeof Bell }[] = [
  { key: 'in_app', label: 'In-app', icon: Bell },
  { key: 'email', label: 'Email', icon: Mail },
  { key: 'slack', label: 'Slack', icon: MessageSquare },
  { key: 'push', label: 'Push', icon: Smartphone },
]

export const EVENTS: { key: string; label: string; description: string; icon: typeof Bell }[] = [
  { key: 'new_message', label: 'New message', description: 'A new conversation or reply arrives in a channel you can access', icon: MessageSquare },
  { key: 'handoff', label: 'AI handoff', description: 'An AI agent hands a conversation to a human', icon: Headset },
  { key: 'mention', label: 'Mentions', description: 'A teammate @mentions you in a note or post', icon: AtSign },
  { key: 'new_lead', label: 'New lead', description: 'A lead is captured from an ad, form or conversation', icon: UserPlus },
  { key: 'call_missed', label: 'Missed call', description: 'A call is missed or goes to voicemail', icon: PhoneMissed },
  { key: 'post_failed', label: 'Post failed', description: 'A scheduled post fails to publish', icon: TriangleAlert },
  { key: 'ad_alert', label: 'Ad alert', description: 'Spend or cost per lead crosses a threshold', icon: Megaphone },
  { key: 'weekly_report', label: 'Weekly report', description: 'A summary of your workspace performance every Monday', icon: CalendarClock },
]

const DEFAULT: Prefs = Object.fromEntries(EVENTS.map((e) => [e.key, { in_app: true, email: ['handoff', 'post_failed', 'weekly_report'].includes(e.key), slack: false, push: ['handoff', 'mention'].includes(e.key) }]))

function withDefaults(p: Prefs | undefined): Prefs {
  return Object.fromEntries(EVENTS.map((e) => [e.key, { ...DEFAULT[e.key], ...(p?.[e.key] ?? {}) }]))
}

export function Notifications() {
  const { user, workspace } = useWorkspace()
  const q = useList('notification_prefs', { filters: [f.eq('user_id', user?.id ?? '')] }, { enabled: !!user })
  const row = q.data?.[0]
  const { draft, setDraft, dirty, markSaved, discard } = useDraft<Prefs>(q.isLoading ? null : withDefaults(row?.prefs))
  const update = useUpdate('notification_prefs')
  const insert = useInsert('notification_prefs')

  const save = () => {
    if (!draft || !user) return
    const done = { onSuccess: () => { markSaved(); toast.success('Notification preferences saved') } }
    if (row) update.mutate({ id: row.id, patch: { prefs: draft } }, done)
    else insert.mutate({ user_id: user.id, prefs: draft }, done)
  }
  const setCell = (event: string, ch: Channel, v: boolean) => draft && setDraft({ ...draft, [event]: { ...draft[event], [ch]: v } })
  const setColumn = (ch: Channel, v: boolean) => draft && setDraft(Object.fromEntries(Object.entries(draft).map(([k, x]) => [k, { ...x, [ch]: v }])))
  const muteAll = () => draft && setDraft(Object.fromEntries(Object.entries(draft).map(([k]) => [k, { in_app: true, email: false, slack: false, push: false }])))

  return (
    <div className="space-y-6">
      <SectionCard
        title="Notification preferences"
        description={`Choose how you hear about activity in ${workspace.name}. These settings only apply to you.`}
        actions={<Button size="sm" variant="outline" onClick={muteAll} disabled={!draft}><BellRing /> In-app only</Button>}
        bodyClassName="px-0 pb-0"
      >
        {q.isLoading || !draft ? (
          <div className="space-y-3 px-5 pb-5">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}
          </div>
        ) : q.isError ? (
          <EmptyState compact icon={Bell} title="Couldn’t load your preferences" description="Check your connection and try again." action={<Button size="sm" variant="outline" onClick={() => q.refetch()}>Try again</Button>} />
        ) : (
          <div className="overflow-x-auto border-t border-border/70">
            <table className="w-full min-w-[640px] text-sm">
              <caption className="sr-only">Notification channels per event</caption>
              <thead>
                <tr>
                  <th scope="col" className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Event</th>
                  {CHANNELS.map((c) => {
                    const all = Object.values(draft).every((x) => x[c.key])
                    return (
                      <th key={c.key} scope="col" className="w-24 px-3 py-3 text-center">
                        <div className="flex flex-col items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 text-[13px] font-semibold"><c.icon className="size-3.5" />{c.label}</span>
                          <button type="button" onClick={() => setColumn(c.key, !all)} className="text-[11px] font-medium text-[#2b6cb0] hover:underline dark:text-accent">
                            {all ? 'None' : 'All'}
                          </button>
                        </div>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {EVENTS.map((e) => (
                  <tr key={e.key} className="hover:bg-muted/40">
                    <th scope="row" className="px-5 py-3 text-left font-normal">
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft"><e.icon className="size-4" /></span>
                        <span>
                          <span className="block font-medium">{e.label}</span>
                          <span className="block text-xs text-muted-foreground">{e.description}</span>
                        </span>
                      </div>
                    </th>
                    {CHANNELS.map((c) => (
                      <td key={c.key} className="px-3 py-3 text-center">
                        <Switch checked={draft[e.key][c.key]} onCheckedChange={(v) => setCell(e.key, c.key, v)} aria-label={`${e.label} via ${c.label}`} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
      <p className="text-xs text-muted-foreground">
        Slack notifications go to the channel set up under Integrations. Push notifications need the mobile app or browser notifications enabled.
      </p>
      <SaveBar dirty={dirty} saving={update.isPending || insert.isPending} onSave={save} onDiscard={discard} />
    </div>
  )
}
