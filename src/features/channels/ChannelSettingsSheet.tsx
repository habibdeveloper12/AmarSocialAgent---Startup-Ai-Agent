import { Bot, Clock, Globe2, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { CHANNELS } from '@shared/channels.ts'
import type { AiAgent, BusinessHours, Channel, ChannelSettings } from '@shared/types.ts'
import { ChannelIcon } from '@/components/channel'
import { Button } from '@/components/ui/button'
import { RadioCards, Select, Switch } from '@/components/ui/form-controls'
import { Sheet, SheetContent } from '@/components/ui/overlays'
import { Field, Input, Separator, Textarea } from '@/components/ui/primitives'
import { useUpdate } from '@/data/hooks'
import { useWorkspace } from '@/app/session'
import { assignedAgent } from './channelUtils'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const NONE = '__none'

export function ChannelSettingsSheet({ channel, agents, open, onOpenChange, readOnly }: {
  channel: Channel | null
  agents: AiAgent[] | undefined
  open: boolean
  onOpenChange: (v: boolean) => void
  readOnly: boolean
}) {
  const { workspace } = useWorkspace()
  const [form, setForm] = useState<ChannelSettings | null>(null)
  const updateChannel = useUpdate('channels')
  const updateAgent = useUpdate('ai_agents')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!channel || !open) return
    const current = assignedAgent(channel, agents)
    const hours: BusinessHours = channel.settings?.custom_hours ?? workspace.business_hours
    setForm({
      signature: channel.settings?.signature ?? '',
      working_hours: channel.settings?.working_hours ?? 'workspace',
      custom_hours: { timezone: hours.timezone ?? workspace.timezone, days: [...hours.days].sort((a, b) => a.day - b.day) },
      ai_agent_id: current?.id ?? null,
      auto_assign: channel.settings?.auto_assign ?? true,
    })
    // Only when opening a different channel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel?.id, open])

  if (!channel) return null
  const def = CHANNELS[channel.type]

  const save = async () => {
    if (!form) return
    setSaving(true)
    try {
      const settings: ChannelSettings = { ...form, custom_hours: form.working_hours === 'custom' ? form.custom_hours : undefined }
      await updateChannel.mutateAsync({ id: channel.id, patch: { settings } })
      // Keep ai_agents.channel_ids in step with the channel's assignment.
      for (const a of agents ?? []) {
        const has = a.channel_ids.includes(channel.id)
        const should = a.id === form.ai_agent_id
        if (has !== should) {
          await updateAgent.mutateAsync({ id: a.id, patch: { channel_ids: should ? [...a.channel_ids, channel.id] : a.channel_ids.filter((x) => x !== channel.id) } })
        }
      }
      toast.success('Channel settings saved')
      onOpenChange(false)
    } catch {
      /* hooks already toast the error */
    } finally {
      setSaving(false)
    }
  }

  const setDay = (day: number, patch: Partial<BusinessHours['days'][number]>) =>
    setForm((f) => f && { ...f, custom_hours: { ...f.custom_hours!, days: f.custom_hours!.days.map((d) => (d.day === day ? { ...d, ...patch } : d)) } })

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        width="max-w-lg"
        title={<span className="flex items-center gap-2"><ChannelIcon type={channel.type} size={22} /> {channel.name}</span>}
        description={`${def.label} · ${channel.handle}`}
      >
        {form && (
          <fieldset disabled={readOnly} className="contents">
          <div className="flex min-h-full flex-col">
            <div className="flex-1 space-y-6 p-5">
              <Field label="Default signature" hint="Appended to replies sent from this channel. Leave blank for none.">
                <Textarea value={form.signature} onChange={(e) => setForm({ ...form, signature: e.target.value })} placeholder={`— The ${workspace.name} team`} className="min-h-[72px]" />
              </Field>

              <Separator />

              <div className="space-y-2.5">
                <div>
                  <h3 className="text-sm font-semibold">Working hours</h3>
                  <p className="text-xs text-muted-foreground">Outside these hours the AI agent handles conversations and replies set expectations.</p>
                </div>
                <RadioCards
                  value={form.working_hours}
                  onChange={(v) => setForm({ ...form, working_hours: v })}
                  options={[
                    { value: 'workspace', label: 'Workspace hours', description: `Use ${workspace.name}’s business hours (${workspace.timezone})`, icon: <Globe2 /> },
                    { value: 'always', label: 'Always open', description: 'Treat this channel as staffed 24/7', icon: <Sun /> },
                    { value: 'custom', label: 'Custom hours', description: 'Set hours just for this channel', icon: <Clock /> },
                  ]}
                />
                {form.working_hours === 'custom' && form.custom_hours && (
                  <div className="space-y-1.5 rounded-xl border border-border p-3">
                    {form.custom_hours.days.map((d) => (
                      <div key={d.day} className="flex items-center gap-2.5">
                        <Switch checked={d.open} onCheckedChange={(v) => setDay(d.day, { open: v })} aria-label={`${DAYS[d.day]} open`} />
                        <span className="w-9 text-sm font-medium">{DAYS[d.day]}</span>
                        {d.open ? (
                          <div className="flex flex-1 items-center gap-1.5">
                            <Input type="time" value={d.start} onChange={(e) => setDay(d.day, { start: e.target.value })} className="h-8 min-w-0 px-2" aria-label={`${DAYS[d.day]} opens`} />
                            <span className="text-xs text-muted-foreground">to</span>
                            <Input type="time" value={d.end} onChange={(e) => setDay(d.day, { end: e.target.value })} className="h-8 min-w-0 px-2" aria-label={`${DAYS[d.day]} closes`} />
                          </div>
                        ) : (
                          <span className="text-sm text-muted-foreground">Closed</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <Separator />

              <Field label={<span className="inline-flex items-center gap-1.5"><Bot className="size-4" /> AI agent</span>} hint="The agent that answers new conversations on this channel.">
                <Select
                  value={form.ai_agent_id ?? NONE}
                  onValueChange={(v) => setForm({ ...form, ai_agent_id: v === NONE ? null : v })}
                  disabled={readOnly}
                  aria-label="AI agent"
                  options={[
                    { value: NONE, label: 'No AI agent (humans only)' },
                    ...(agents ?? []).map((a) => ({ value: a.id, label: `${a.avatar ? `${a.avatar} ` : ''}${a.name}${a.status !== 'active' ? ` (${a.status})` : ''}` })),
                  ]}
                />
              </Field>

              <label className="flex items-start justify-between gap-4 rounded-xl border border-border p-3">
                <span>
                  <span className="block text-sm font-semibold">Auto-assign conversations</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">Route handed-off chats to available teammates round-robin.</span>
                </span>
                <Switch checked={form.auto_assign} onCheckedChange={(v) => setForm({ ...form, auto_assign: v })} aria-label="Auto-assign conversations" />
              </label>
            </div>
            <div className="glass sticky bottom-0 flex justify-end gap-2 border-t border-border/60 px-5 py-3">
              <Button variant="ghost" type="button" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="button" onClick={save} loading={saving} disabled={readOnly}>Save changes</Button>
            </div>
          </div>
          </fieldset>
        )}
      </SheetContent>
    </Sheet>
  )
}
