// Thread header: contact identity, channel, status and the conversation actions.

import { AlarmClock, ArrowLeft, Bot, Check, CheckCircle2, ChevronDown, Flag, Hand, MoreHorizontal, PanelRight, RotateCcw, Tag as TagIcon, UserPlus, X } from 'lucide-react'
import type { ReactElement } from 'react'
import { CHANNELS } from '@shared/channels.ts'
import type { Contact, Conversation } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { ChannelBadge } from '@/components/channel'
import { StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/form-controls'
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger, Tooltip,
} from '@/components/ui/overlays'
import { Skeleton } from '@/components/ui/primitives'
import { useList } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { cn } from '@/lib/utils'
import { PRIORITIES, snoozePresets } from './lib'
import type { useConversationActions } from './useConversationActions'

type Actions = ReturnType<typeof useConversationActions>

export function ThreadHeader({
  conv, contact, actions, onBack, onToggleProfile, profileOpen,
}: {
  conv: Conversation
  contact: Contact | null | undefined
  actions: Actions
  onBack?: () => void
  onToggleProfile: () => void
  profileOpen: boolean
}) {
  const { can, members, user } = useWorkspace()
  const me = user?.id ?? null
  const canAssign = can('inbox.assign')
  const canReply = can('inbox.reply')
  const tagsQ = useList('tags', { order: [{ column: 'name' }] })
  const assignee = members.find((m) => m.user_id === conv.assignee_id)
  const identityHandle = contact?.email ?? contact?.phone ?? ''
  const gate = (ok: boolean, perm: 'inbox.assign' | 'inbox.reply', el: ReactElement) => (ok ? el : <Tooltip content={permissionHint(perm)}><span>{el}</span></Tooltip>)

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-2 border-b border-border/70 bg-surface px-3 py-2.5 sm:gap-x-3 sm:px-4">
      {onBack && (
        <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label="Back to conversations"><ArrowLeft /></Button>
      )}
      <button onClick={onToggleProfile} className="flex min-w-[220px] flex-1 basis-[240px] items-center gap-3 rounded-lg text-left" aria-label="Show contact profile">
        <span className="relative shrink-0">
          {contact ? <Avatar name={contact.name} src={contact.avatar_url} size={38} /> : <Skeleton className="size-[38px] rounded-full" />}
          <span className="absolute -bottom-0.5 -right-0.5"><ChannelBadge type={conv.channel_type} size={16} /></span>
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate text-[15px] font-semibold">{contact?.name ?? 'Loading…'}</span>
            <StatusBadge status={conv.status} className="hidden sm:inline-flex" />
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            via {CHANNELS[conv.channel_type].shortLabel}{identityHandle && ` · ${identityHandle}`}{conv.subject && ` · ${conv.subject}`}
          </span>
        </span>
      </button>

      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        {conv.status !== 'closed' && (
          conv.handled_by === 'bot' || conv.needs_human
            ? gate(canReply, 'inbox.reply', (
              <Button size="sm" onClick={actions.takeOver} loading={actions.takingOver} disabled={!canReply} className="hidden md:inline-flex">
                {!actions.takingOver && <Hand />} Take over
              </Button>
            ))
            : conv.ai_agent_id && gate(canReply, 'inbox.reply', (
              <Button size="sm" variant="outline" onClick={actions.handBack} disabled={!canReply || actions.pending} className="hidden lg:inline-flex">
                <Bot /> Hand back to AI
              </Button>
            ))
        )}

        <DropdownMenu>
          {gate(canAssign, 'inbox.assign', (
            <DropdownMenuTrigger asChild disabled={!canAssign}>
              <Button variant="outline" size="sm" className="gap-1.5 px-2" aria-label="Assign conversation">
                {assignee ? <Avatar name={assignee.profile?.full_name ?? '?'} size={20} /> : <UserPlus />}
                <span className="hidden max-w-24 truncate xl:inline">{assignee ? (assignee.user_id === me ? 'You' : assignee.profile?.full_name.split(' ')[0]) : 'Assign'}</span>
                <ChevronDown className="!size-3.5 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
          ))}
          <DropdownMenuContent className="w-60">
            <DropdownMenuItem onSelect={() => actions.assign(me)} disabled={conv.assignee_id === me}><Check /> Assign to me</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Team members</DropdownMenuLabel>
            {members.filter((m) => m.status === 'active' && m.role !== 'viewer').map((m) => (
              <DropdownMenuItem key={m.user_id} onSelect={() => actions.assign(m.user_id)}>
                <Avatar name={m.profile?.full_name ?? '?'} size={22} />
                <span className="min-w-0 flex-1 truncate">{m.profile?.full_name ?? 'Member'}{m.user_id === me && ' (you)'}</span>
                {m.user_id === conv.assignee_id && <Check className="!text-primary" />}
              </DropdownMenuItem>
            ))}
            {conv.assignee_id && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => actions.assign(null)}><X /> Unassign</DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {conv.status === 'closed' ? (
          gate(canAssign, 'inbox.assign', <Button size="sm" variant="outline" onClick={actions.reopen} disabled={!canAssign || actions.pending}><RotateCcw /> <span className="hidden sm:inline">Reopen</span></Button>)
        ) : (
          <>
            <DropdownMenu>
              {gate(canAssign, 'inbox.assign', (
                <DropdownMenuTrigger asChild disabled={!canAssign}>
                  <Button variant="outline" size="icon-sm" aria-label="Snooze conversation"><AlarmClock /></Button>
                </DropdownMenuTrigger>
              ))}
              <DropdownMenuContent className="w-56">
                <DropdownMenuLabel>Snooze until</DropdownMenuLabel>
                {snoozePresets().map((p) => (
                  <DropdownMenuItem key={p.label} onSelect={() => actions.snooze(p.until, p.label)}>
                    <span className="flex-1">{p.label}</span>
                    <span className="text-xs text-muted-foreground">{p.hint}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {gate(canAssign, 'inbox.assign', (
              <Button size="sm" variant="outline" onClick={actions.close} disabled={!canAssign || actions.pending} aria-label="Close conversation">
                <CheckCircle2 /> <span className="hidden sm:inline">Close</span>
              </Button>
            ))}
          </>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="More actions"><MoreHorizontal /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56">
            {conv.status !== 'closed' && (conv.handled_by === 'bot' || conv.needs_human) && (
              <DropdownMenuItem onSelect={actions.takeOver} disabled={!canReply} className="md:hidden"><Hand /> Take over from AI</DropdownMenuItem>
            )}
            {conv.status !== 'closed' && conv.handled_by === 'human' && !conv.needs_human && conv.ai_agent_id && (
              <DropdownMenuItem onSelect={actions.handBack} disabled={!canReply}><Bot /> Hand back to AI</DropdownMenuItem>
            )}
            <DropdownMenuSub>
              <DropdownMenuSubTrigger disabled={!canAssign}><Flag className="text-muted-foreground" /> Priority</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {PRIORITIES.map((p) => (
                  <DropdownMenuItem key={p.value} onSelect={() => actions.setPriority(p.value)}>
                    <Flag className={cn(p.className, '!text-current')} fill={p.value === 'urgent' || p.value === 'high' ? 'currentColor' : 'none'} />
                    <span className={cn('flex-1', p.className)}>{p.label}</span>
                    {conv.priority === p.value && <Check className="!text-primary" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger disabled={!canAssign}><TagIcon className="text-muted-foreground" /> Tags</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-72 overflow-y-auto">
                {(tagsQ.data ?? []).map((t) => (
                  <DropdownMenuCheckboxItem
                    key={t.id}
                    checked={conv.tags.includes(t.name)}
                    onSelect={(e) => e.preventDefault()}
                    onCheckedChange={(v) => actions.setTags(v ? [...conv.tags, t.name] : conv.tags.filter((x) => x !== t.name))}
                  >
                    <span className="mr-2 size-2 rounded-full" style={{ background: t.colour }} />
                    {t.name}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </DropdownMenuContent>
        </DropdownMenu>

        <Tooltip content={profileOpen ? 'Hide contact profile' : 'Show contact profile'}>
          <Button variant={profileOpen ? 'soft' : 'ghost'} size="icon-sm" onClick={onToggleProfile} aria-label="Toggle contact profile" aria-pressed={profileOpen}>
            <PanelRight />
          </Button>
        </Tooltip>
      </div>
    </div>
  )
}
