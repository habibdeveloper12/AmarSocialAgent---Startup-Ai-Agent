// Message composer: reply / internal note, saved replies ("/"), emoji, attachments, AI suggest,
// and the approved-template picker when the channel's messaging window has closed.

import { AnimatePresence, motion } from 'framer-motion'
import { Clock, FileText, Loader2, Lock, Paperclip, Send, Smile, Sparkles, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { toast } from 'sonner'
import { CHANNELS, messagingWindowState } from '@shared/channels.ts'
import type { Attachment, Contact, Conversation } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { CapabilityGate } from '@/components/channel'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/form-controls'
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from '@/components/ui/overlays'
import { Badge, Kbd, Textarea } from '@/components/ui/primitives'
import { useInvoke, useList, useRow } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt } from '@/lib/utils'
import { firstName, hoursLabel, TEMPLATES, useNow } from './lib'

const EmojiPanel = lazy(() => import('./EmojiPanel'))

type Mode = 'reply' | 'note'

export function Composer({ conv, contact, lastInboundText, onSent }: { conv: Conversation; contact: Contact | null | undefined; lastInboundText: string | null; onSent: () => void }) {
  const { can } = useWorkspace()
  const canReply = can('inbox.reply')
  const now = useNow(30000)
  const [mode, setMode] = useState<Mode>('reply')
  const win = messagingWindowState(conv.channel_type, conv.last_inbound_at, now)
  const def = CHANNELS[conv.channel_type]

  if (!canReply) {
    return (
      <div className="border-t border-border/70 bg-surface p-3">
        <Tooltip content={permissionHint('inbox.reply')}>
          <div tabIndex={0} className="flex cursor-not-allowed items-center gap-2 rounded-xl border border-dashed border-border bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
            <Lock className="size-4" /> You have read-only access to this conversation.
          </div>
        </Tooltip>
      </div>
    )
  }

  return (
    <div className="border-t border-border/70 bg-surface">
      {mode === 'reply' && win.open && win.hoursLeft != null && win.hoursLeft < 3 && (
        <div className="flex items-center gap-2 border-b border-warning/30 bg-warning-soft px-4 py-1.5 text-xs text-[#7a5500] dark:text-[#f5cf6e]">
          <Clock className="size-3.5 shrink-0" />
          <span><strong>{hoursLabel(win.hoursLeft)}</strong> left to reply freely on {def.shortLabel}. After that you’ll need an approved template.</span>
        </div>
      )}
      <div className="p-3">
        {mode === 'reply' && !win.open ? (
          <TemplatePicker conv={conv} contact={contact} mode={mode} setMode={setMode} onSent={onSent} />
        ) : (
          <FreeComposer conv={conv} lastInboundText={lastInboundText} mode={mode} setMode={setMode} onSent={onSent} />
        )}
      </div>
    </div>
  )
}

function ModeToggle({ mode, setMode }: { mode: Mode; setMode: (m: Mode) => void }) {
  return (
    <Segmented
      size="sm"
      value={mode}
      onChange={setMode}
      options={[
        { value: 'reply', label: 'Reply', icon: <Send className="!size-3.5" /> },
        { value: 'note', label: 'Note', icon: <Lock className="!size-3.5" /> },
      ]}
    />
  )
}

function FreeComposer({ conv, lastInboundText, mode, setMode, onSent }: { conv: Conversation; lastInboundText: string | null; mode: Mode; setMode: (m: Mode) => void; onSent: () => void }) {
  const { backend } = useWorkspace()
  const [text, setText] = useState('')
  const [files, setFiles] = useState<Attachment[]>([])
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [menuIndex, setMenuIndex] = useState(0)
  const [menuDismissed, setMenuDismissed] = useState(false)
  const ta = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const draftKey = `asc-draft-${conv.id}-${mode}`

  const repliesQ = useList('saved_replies', { order: [{ column: 'title' }] })
  const send = useInvoke('send-message', { invalidate: ['messages', 'conversations'] })
  const suggest = useInvoke<{ text: string }>('ai-write')

  // Per-conversation drafts (per-viewer convenience only).
  useEffect(() => {
    try {
      setText(sessionStorage.getItem(draftKey) ?? '')
    } catch {
      setText('')
    }
    setFiles([])
  }, [draftKey])
  useEffect(() => {
    try {
      if (text) sessionStorage.setItem(draftKey, text)
      else sessionStorage.removeItem(draftKey)
    } catch {
      /* ignore */
    }
  }, [text, draftKey])

  // Autosize
  useEffect(() => {
    const el = ta.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 200) + 'px'
  }, [text])

  const slash = /^\/(\S*)$/.exec(text)
  const matches = useMemo(() => {
    if (!slash) return []
    const q = slash[1].toLowerCase()
    return (repliesQ.data ?? []).filter((r) => r.shortcut.toLowerCase().includes(q) || r.title.toLowerCase().includes(q)).slice(0, 6)
  }, [slash, repliesQ.data])
  const menuOpen = !!slash && !menuDismissed && matches.length > 0

  useEffect(() => {
    setMenuIndex(0)
    if (!text.startsWith('/')) setMenuDismissed(false)
  }, [text])

  const insert = (s: string) => {
    const el = ta.current
    if (!el) return setText((t) => t + s)
    const start = el.selectionStart ?? text.length
    const end = el.selectionEnd ?? text.length
    const next = text.slice(0, start) + s + text.slice(end)
    setText(next)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start + s.length, start + s.length)
    })
  }

  const submit = () => {
    const body = text.trim()
    if ((!body && !files.length) || send.isPending || uploading > 0) return
    send.mutate(
      { conversationId: conv.id, body, note: mode === 'note' || undefined, attachments: files.length ? files : undefined },
      {
        onSuccess: () => {
          setText('')
          setFiles([])
          onSent()
        },
      },
    )
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (menuOpen) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setMenuIndex((i) => (i + 1) % matches.length); return }
      if (e.key === 'ArrowUp') { e.preventDefault(); setMenuIndex((i) => (i - 1 + matches.length) % matches.length); return }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); setText(matches[menuIndex].body); return }
      if (e.key === 'Escape') { e.preventDefault(); setMenuDismissed(true); return }
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  // Files are uploaded straight away so the platform (Messenger, Instagram…) can fetch them by public URL.
  const [uploading, setUploading] = useState(0)
  const onFiles = async (list: FileList | null) => {
    if (!list) return
    const picked = [...list].slice(0, Math.max(0, 4 - files.length))
    setUploading((n) => n + picked.length)
    for (const file of picked) {
      try {
        const url = await backend.uploadFile(conv.workspace_id, file, file.name)
        const att: Attachment = {
          type: file.type.startsWith('image/') ? 'image' : file.type.startsWith('audio/') ? 'audio' : file.type.startsWith('video/') ? 'video' : 'file',
          url, name: file.name, size: file.size,
        }
        setFiles((f) => [...f, att].slice(0, 4))
      } catch (e) {
        toast.error(e instanceof Error ? e.message : `Couldn’t upload ${file.name}`)
      } finally {
        setUploading((n) => n - 1)
      }
    }
  }

  const note = mode === 'note'
  const sendButton = (
    <Button size="sm" onClick={submit} loading={send.isPending || uploading > 0} disabled={(!text.trim() && !files.length) || uploading > 0} className={cn(note && 'bg-warning hover:bg-warning/90')}>
      {!send.isPending && (note ? <Lock /> : <Send />)}
      {note ? 'Add note' : 'Send'}
    </Button>
  )

  return (
    <div className="relative">
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="glass absolute inset-x-0 bottom-full z-20 mb-2 overflow-hidden rounded-xl border border-border/60 p-1 shadow-lift"
            role="listbox"
            aria-label="Saved replies"
          >
            <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Saved replies</div>
            {matches.map((r, i) => (
              <button
                key={r.id}
                role="option"
                aria-selected={i === menuIndex}
                onMouseEnter={() => setMenuIndex(i)}
                onMouseDown={(e) => { e.preventDefault(); setText(r.body); ta.current?.focus() }}
                className={cn('flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left text-sm', i === menuIndex && 'bg-muted')}
              >
                <Kbd className="mt-0.5 shrink-0">{r.shortcut}</Kbd>
                <span className="min-w-0">
                  <span className="block font-medium">{r.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{r.body}</span>
                </span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <div className={cn('rounded-xl border transition-colors focus-within:border-transparent focus-within:outline-2 focus-within:outline-ring', note ? 'border-note-border bg-note' : 'border-input bg-surface')}>
        {files.length > 0 && (
          <div className="flex flex-wrap gap-2 px-3 pt-3">
            {files.map((file, i) => (
              <span key={i} className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted py-1 pl-1 pr-2 text-xs">
                {file.type === 'image' ? <img src={file.url} alt="" className="size-7 rounded object-cover" /> : <FileText className="ml-1 size-4" />}
                <span className="max-w-32 truncate">{file.name}</span>
                <button aria-label={`Remove ${file.name}`} onClick={() => setFiles((fs) => fs.filter((_, j) => j !== i))}><X className="size-3" /></button>
              </span>
            ))}
          </div>
        )}
        <Textarea
          ref={ta}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
          rows={1}
          placeholder={note ? 'Write an internal note — only your team can see this' : 'Type a reply… (“/” for saved replies)'}
          aria-label={note ? 'Internal note' : 'Reply'}
          className="min-h-[52px] resize-none border-0 bg-transparent px-3 py-3 shadow-none focus-visible:outline-none"
        />
        <div className="flex flex-wrap items-center gap-1 px-2 pb-2">
          <ModeToggle mode={mode} setMode={setMode} />
          <div className="mx-1 h-5 w-px bg-border" />
          <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Insert emoji"><Smile /></Button>
            </PopoverTrigger>
            <PopoverContent side="top" align="start" className="w-auto overflow-hidden p-0">
              <Suspense fallback={<div className="flex h-[380px] w-[320px] items-center justify-center"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>}>
                <EmojiPanel onPick={(e) => { insert(e); setEmojiOpen(false) }} />
              </Suspense>
            </PopoverContent>
          </Popover>
          <Tooltip content="Attach a file (images, PDFs, audio)">
            <Button variant="ghost" size="icon-sm" aria-label="Attach file" onClick={() => fileInput.current?.click()}><Paperclip /></Button>
          </Tooltip>
          <input ref={fileInput} type="file" multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = '' }} />
          <Tooltip content="Saved replies — type / in the message box">
            <Button variant="ghost" size="icon-sm" aria-label="Saved replies" onClick={() => { setText('/'); ta.current?.focus() }}>
              <span className="text-sm font-bold">/</span>
            </Button>
          </Tooltip>
          {!note && (
            <Button
              variant="ghost"
              size="sm"
              className="text-[#245e93] dark:text-accent"
              loading={suggest.isPending}
              disabled={!lastInboundText && !text.trim()}
              onClick={() =>
                suggest.mutate(
                  { mode: 'suggest reply', text: lastInboundText ?? text, conversationId: conv.id },
                  { onSuccess: (r) => { setText(r.text); ta.current?.focus() } },
                )
              }
            >
              {!suggest.isPending && <Sparkles />} Suggest reply
            </Button>
          )}
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-[11px] text-muted-foreground 2xl:inline"><Kbd>Enter</Kbd> send · <Kbd>Shift</Kbd>+<Kbd>Enter</Kbd> new line</span>
            {note ? sendButton : <CapabilityGate channel={conv.channel_type} capability="can_send_dms">{sendButton}</CapabilityGate>}
          </div>
        </div>
      </div>
    </div>
  )
}

function TemplatePicker({ conv, contact, mode, setMode, onSent }: { conv: Conversation; contact: Contact | null | undefined; mode: Mode; setMode: (m: Mode) => void; onSent: () => void }) {
  const { workspace, profile } = useWorkspace()
  const channelQ = useRow('channels', conv.channel_id)
  const vars = { first: firstName(contact?.name), business: workspace.name, agent: firstName(profile?.full_name) }
  // A real WhatsApp number shows its own approved templates; {{1}}, {{2}}, {{3}} are filled with name, business, agent.
  const real = ((channelQ.data?.settings as { whatsapp?: { templates?: { name: string; language: string; category: string; body: string }[] } } | undefined)?.whatsapp?.templates ?? [])
  const params = [vars.first, vars.business, vars.agent]
  const list = real.length
    ? real.map((t) => ({ name: t.name, label: t.name.replace(/_/g, ' '), category: t.category, language: t.language, count: (t.body.match(/\{\{\d+\}\}/g) ?? []).length, body: () => t.body.replace(/\{\{(\d+)\}\}/g, (_m: string, n: string) => params[Number(n) - 1] ?? '') }))
    : TEMPLATES.map((t) => ({ ...t, language: 'en_AU', count: 0 }))
  const [picked, setSelected] = useState<string | null>(null)
  const selected = picked ?? list[0]?.name
  const send = useInvoke('send-message', { invalidate: ['messages', 'conversations'], success: 'Template message sent' })
  const tpl = list.find((t) => t.name === selected) ?? list[0]
  const body = tpl ? tpl.body(vars) : ''
  const templateArg = tpl && real.length ? JSON.stringify({ name: tpl.name, language: tpl.language, params: params.slice(0, tpl.count) }) : tpl?.name

  const button = (
    <Button size="sm" loading={send.isPending} disabled={!tpl} onClick={() => send.mutate({ conversationId: conv.id, body, template: templateArg }, { onSuccess: onSent })}>
      {!send.isPending && <Send />} Send template
    </Button>
  )

  return (
    <div className="rounded-xl border border-input bg-surface p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold"><FileText className="size-4" /> Approved templates</div>
        <ModeToggle mode={mode} setMode={setMode} />
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-2" role="radiogroup" aria-label="Template">
        {list.map((t) => (
          <button
            key={t.name}
            role="radio"
            aria-checked={t.name === selected}
            onClick={() => setSelected(t.name)}
            className={cn('shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition', t.name === selected ? 'border-primary bg-primary-soft' : 'border-border hover:bg-muted')}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="rounded-lg bg-muted/70 p-3">
        <div className="mb-1 flex items-center gap-2 text-[11px] text-muted-foreground">
          <code className="font-mono">{tpl.name}</code>
          <Badge variant={tpl.category === 'Utility' ? 'info' : 'primary'}>{tpl.category}</Badge>
          <Badge variant="success">Approved</Badge>
        </div>
        <p className="text-sm leading-relaxed">{body}</p>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">Last customer message {fmt.relative(conv.last_inbound_at)}</span>
        <CapabilityGate channel={conv.channel_type} capability="can_send_dms">{button}</CapabilityGate>
      </div>
    </div>
  )
}
