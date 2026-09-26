import { Command } from 'cmdk'
import { AnimatePresence, motion } from 'framer-motion'
import { FlaskConical, Moon, PenSquare, Search, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChannelIcon } from '@/components/channel'
import { Avatar } from '@/components/ui/form-controls'
import { Kbd } from '@/components/ui/primitives'
import { useInvoke, useList } from '@/data/hooks'
import { DEMO_TOOLS } from '@/data/backend'
import { ALL_NAV } from '../nav'
import { useWorkspace } from '../session'
import { useTheme } from '../theme'

const itemCls =
  'flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-foreground aria-selected:bg-muted data-[disabled=true]:opacity-50 [&_svg]:size-4 [&_svg]:text-muted-foreground'
const groupCls = '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground'

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const navigate = useNavigate()
  const { toggle } = useTheme()
  const { workspaces, switchWorkspace, workspace } = useWorkspace()
  const [search, setSearch] = useState('')
  const contacts = useList('contacts', { order: [{ column: 'last_seen_at', ascending: false }] }, { enabled: open })
  const conversations = useList('conversations', { order: [{ column: 'last_message_at', ascending: false }], limit: 200 }, { enabled: open })
  const sim = useInvoke('simulate', { success: 'Simulated inbound message', invalidate: ['conversations', 'messages', 'contacts', 'notifications'] })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])

  useEffect(() => {
    if (!open) setSearch('')
  }, [open])

  const go = (to: string) => {
    navigate(to)
    onOpenChange(false)
  }
  const contactById = new Map((contacts.data ?? []).map((c) => [c.id, c]))

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70]">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-dark/40 backdrop-blur-[2px]" onClick={() => onOpenChange(false)} />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.16 }}
            className="glass relative mx-auto mt-[12vh] w-[calc(100vw-32px)] max-w-xl overflow-hidden rounded-2xl border border-border/60 shadow-lift"
          >
            <Command label="Command palette" loop onKeyDown={(e) => e.key === 'Escape' && onOpenChange(false)}>
              <div className="flex items-center gap-2 border-b border-border/60 px-4">
                <Search className="size-4 text-muted-foreground" />
                <Command.Input autoFocus value={search} onValueChange={setSearch} placeholder="Type a command or search…" className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
                <Kbd>Esc</Kbd>
              </div>
              <Command.List className="max-h-[60vh] overflow-y-auto p-2">
                <Command.Empty className="py-10 text-center text-sm text-muted-foreground">No results for “{search}”.</Command.Empty>
                <Command.Group heading="Go to" className={groupCls}>
                  {ALL_NAV.map((n) => (
                    <Command.Item key={n.to} value={`${n.label} ${n.keywords ?? ''}`} onSelect={() => go(n.to)} className={itemCls}>
                      <n.icon /> {n.label}
                    </Command.Item>
                  ))}
                </Command.Group>
                <Command.Group heading="Actions" className={groupCls}>
                  <Command.Item value="new post compose create publish" onSelect={() => go('/publisher/compose')} className={itemCls}><PenSquare /> Create a post</Command.Item>
                  <Command.Item value="new contact add" onSelect={() => go('/contacts?new=1')} className={itemCls}><UserPlus /> Add a contact</Command.Item>
                  {DEMO_TOOLS && <Command.Item value="simulate inbound message demo" onSelect={() => { sim.mutate({ kind: 'message' }); onOpenChange(false) }} className={itemCls}><FlaskConical /> Simulate inbound message</Command.Item>}
                  <Command.Item value="toggle dark light mode theme colour" onSelect={() => { toggle(); onOpenChange(false) }} className={itemCls}><Moon /> Toggle dark mode</Command.Item>
                </Command.Group>
                {workspaces.length > 1 && (
                  <Command.Group heading="Switch workspace" className={groupCls}>
                    {workspaces.filter((w) => w.id !== workspace.id).map((w) => (
                      <Command.Item key={w.id} value={`workspace switch ${w.name}`} onSelect={() => { switchWorkspace(w.id); onOpenChange(false) }} className={itemCls}>
                        <span className="flex size-5 items-center justify-center rounded-md text-[10px] font-bold text-dark" style={{ background: w.brand_colour }}>{w.name[0]}</span>
                        {w.name}
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
                {search.length > 1 && (
                  <>
                    <Command.Group heading="Contacts" className={groupCls}>
                      {(contacts.data ?? []).slice(0, 60).map((c) => (
                        <Command.Item key={c.id} value={`contact ${c.name} ${c.email ?? ''} ${c.phone ?? ''}`} onSelect={() => go(`/contacts/${c.id}`)} className={itemCls}>
                          <Avatar name={c.name} size={22} /> <span className="flex-1 truncate">{c.name}</span>
                          <span className="truncate text-xs text-muted-foreground">{c.email}</span>
                        </Command.Item>
                      ))}
                    </Command.Group>
                    <Command.Group heading="Conversations" className={groupCls}>
                      {(conversations.data ?? []).slice(0, 80).map((c) => (
                        <Command.Item key={c.id} value={`conversation ${contactById.get(c.contact_id)?.name ?? ''} ${c.last_message_preview}`} onSelect={() => go(`/inbox/${c.id}`)} className={itemCls}>
                          <ChannelIcon type={c.channel_type} size={20} rounded="full" />
                          <span className="w-28 shrink-0 truncate font-medium">{contactById.get(c.contact_id)?.name}</span>
                          <span className="truncate text-xs text-muted-foreground">{c.last_message_preview}</span>
                        </Command.Item>
                      ))}
                    </Command.Group>
                  </>
                )}
              </Command.List>
            </Command>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
