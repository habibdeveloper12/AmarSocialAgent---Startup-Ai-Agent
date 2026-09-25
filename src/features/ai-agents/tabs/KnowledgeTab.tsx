import { AnimatePresence, motion } from 'framer-motion'
import { BookOpen, Brain, CheckCircle2, ChevronDown, Database, ExternalLink, FileUp, Globe, Loader2, MoreHorizontal, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { AiAgent, KnowledgeItem, KnowledgeType } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { EmptyState, ListSkeleton } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, Tooltip } from '@/components/ui/overlays'
import { Badge, Card, CardContent, Field, Input, Progress, Textarea } from '@/components/ui/primitives'
import { useInvoke, useRemove, useUpdate } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt, sleep, sum } from '@/lib/utils'
import { KNOWLEDGE_TYPES } from '../lib'
import { ConfirmDialog } from '../parts'

type Pending = { id: string; kind: 'document' | 'url'; title: string; stage: string; progress: number }
const TEXT_TYPES: KnowledgeType[] = ['faq', 'service', 'pricing', 'area']
const PLACEHOLDERS: Record<string, { title: string; content: string }> = {
  faq: { title: 'Do you offer payment plans?', content: 'Yes — interest-free plans are available for treatments over $500…' },
  service: { title: 'Teeth whitening', content: 'What it is, how long it takes, price and who it suits…' },
  pricing: { title: 'Price list', content: 'Check-up and clean $249. Emergency consult $120…' },
  area: { title: 'Areas we service', content: 'Suburbs, regions or postcodes you cover…' },
}

export function KnowledgeTab({ agent, items, loading }: { agent: AiAgent; items: KnowledgeItem[] | undefined; loading: boolean }) {
  const { can, workspace } = useWorkspace()
  const ro = !can('ai.manage')
  const [filter, setFilter] = useState<KnowledgeType | 'all'>('all')
  const [q, setQ] = useState('')
  const [editor, setEditor] = useState<{ type: KnowledgeType; item?: KnowledgeItem } | null>(null)
  const [urlOpen, setUrlOpen] = useState(false)
  const [pending, setPending] = useState<Pending[]>([])
  const [edited, setEdited] = useState<Set<string>>(new Set())
  const [deleting, setDeleting] = useState<KnowledgeItem | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const add = useInvoke<KnowledgeItem>('knowledge', { invalidate: ['knowledge_items'] })
  const retrain = useInvoke<{ retrained: number }>('knowledge', { invalidate: ['knowledge_items', 'ai_agents'] })
  const remove = useRemove('knowledge_items', { success: 'Knowledge item deleted' })
  const [trainProgress, setTrainProgress] = useState<number | null>(null)

  const all = useMemo(() => items ?? [], [items])
  const counts = useMemo(() => Object.fromEntries(Object.keys(KNOWLEDGE_TYPES).map((t) => [t, all.filter((i) => i.type === t).length])), [all])
  const term = q.trim().toLowerCase()
  const shown = all
    .filter((i) => (filter === 'all' || i.type === filter) && (!term || i.title.toLowerCase().includes(term) || i.content.toLowerCase().includes(term)))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
  const groups = (Object.keys(KNOWLEDGE_TYPES) as KnowledgeType[]).map((t) => ({ type: t, items: shown.filter((i) => i.type === t) })).filter((g) => g.items.length)

  const patchPending = (id: string, p: Partial<Pending>) => setPending((xs) => xs.map((x) => (x.id === id ? { ...x, ...p } : x)))

  async function upload(file: File) {
    const id = Math.random().toString(36).slice(2)
    setPending((xs) => [{ id, kind: 'document', title: file.name, stage: 'Uploading…', progress: 5 }, ...xs])
    const stages: [string, number][] = [['Uploading…', 25], ['Extracting text…', 50], ['Splitting into chunks…', 70], ['Creating embeddings…', 90]]
    for (const [stage, progress] of stages) {
      patchPending(id, { stage, progress })
      await sleep(550)
    }
    const topic = file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ')
    const content = `${topic} — extracted from ${file.name}. ${workspace.name} provides this document to answer common questions. It covers what to expect at your appointment, preparation steps, pricing guidance and our cancellation policy: please give at least 24 hours notice to reschedule. For anything not covered here our team is happy to help.`
    try {
      await add.mutateAsync({ action: 'add', agentId: agent.id, item: { type: 'document', title: file.name, content, source_url: null } })
      patchPending(id, { stage: 'Ready', progress: 100 })
      await sleep(600)
    } finally {
      setPending((xs) => xs.filter((x) => x.id !== id))
    }
  }

  async function crawl(url: string) {
    let host = url
    try { host = new URL(url.startsWith('http') ? url : `https://${url}`).hostname.replace(/^www\./, '') } catch { /* keep as typed */ }
    const id = Math.random().toString(36).slice(2)
    const total = 8 + Math.floor(Math.random() * 8)
    setPending((xs) => [{ id, kind: 'url', title: host, stage: 'Reading sitemap…', progress: 5 }, ...xs])
    await sleep(500)
    for (let n = 1; n <= total; n++) {
      patchPending(id, { stage: `Crawling… ${n} page${n === 1 ? '' : 's'} found`, progress: 5 + (n / total) * 65 })
      await sleep(180)
    }
    patchPending(id, { stage: 'Extracting content…', progress: 80 })
    await sleep(500)
    patchPending(id, { stage: 'Creating embeddings…', progress: 92 })
    const content = `${host} — ${total} pages crawled (Home, About us, Services, Pricing, FAQs, Contact). ${workspace.name} is a ${workspace.industry.toLowerCase()} business. Pages describe services offered, opening hours, locations, how to book and frequently asked questions.`
    try {
      await add.mutateAsync({ action: 'add', agentId: agent.id, item: { type: 'url', title: `${host} (${total} pages)`, content, source_url: url.startsWith('http') ? url : `https://${url}` } })
      patchPending(id, { stage: `Ready — ${total} pages indexed`, progress: 100 })
      await sleep(700)
    } finally {
      setPending((xs) => xs.filter((x) => x.id !== id))
    }
  }

  async function runRetrain() {
    setTrainProgress(4)
    const t = setInterval(() => setTrainProgress((p) => (p == null ? p : Math.min(92, p + 6 + Math.random() * 8))), 180)
    try {
      const [res] = await Promise.all([retrain.mutateAsync({ action: 'retrain', agentId: agent.id }), sleep(1600)])
      setTrainProgress(100)
      setEdited(new Set())
      await sleep(500)
      toast.success(`Retrained on ${res.retrained} items`, { description: 'Embeddings refreshed — answers now use the latest content.' })
    } finally {
      clearInterval(t)
      setTrainProgress(null)
    }
  }

  const addMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="gradient" disabled={ro}><Plus />Add knowledge<ChevronDown className="opacity-70" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-60">
        <DropdownMenuLabel>Write it</DropdownMenuLabel>
        {TEXT_TYPES.map((t) => {
          const I = KNOWLEDGE_TYPES[t].icon
          return <DropdownMenuItem key={t} onSelect={() => setEditor({ type: t })}><I />{KNOWLEDGE_TYPES[t].label}</DropdownMenuItem>
        })}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Import it</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => fileRef.current?.click()}><FileUp />Upload PDF or document</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setUrlOpen(true)}><Globe />Crawl a website</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <div className="space-y-6">
      <input ref={fileRef} type="file" accept=".pdf,.doc,.docx,.txt,.md" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = '' }} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-chart-4/15"><Brain className="size-6" /></span>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">Training status</h3>
              <p className="text-sm text-muted-foreground">
                {all.length} items · {fmt.compact(sum(all, (i) => i.tokens))} tokens · {agent.last_trained_at ? <>last trained <span className="font-medium text-foreground">{fmt.relative(agent.last_trained_at)}</span></> : 'never trained'}
              </p>
            </div>
            <Tooltip content={ro ? permissionHint('ai.manage') : 'Re-embed every item so answers use the latest content'}>
              <span>
                <Button variant="outline" onClick={runRetrain} disabled={ro || trainProgress != null || !all.length}>
                  <RefreshCw className={cn(trainProgress != null && 'animate-spin')} />{trainProgress != null ? 'Retraining…' : 'Retrain'}
                </Button>
              </span>
            </Tooltip>
          </div>
          <AnimatePresence>
            {trainProgress != null && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="pt-4">
                  <Progress value={trainProgress} />
                  <p className="mt-1.5 text-xs text-muted-foreground">{trainProgress < 100 ? `Embedding ${Math.max(1, Math.round((trainProgress / 100) * all.length))} of ${all.length} items…` : 'Done'}</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          {edited.size > 0 && trainProgress == null && (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-warning-soft px-3 py-2 text-sm">
              <RefreshCw className="size-4 shrink-0" />{edited.size} edited item{edited.size === 1 ? '' : 's'} — retrain to refresh {edited.size === 1 ? 'its' : 'their'} embeddings.
            </div>
          )}
        </Card>
        <Card className="bg-accent-soft/40 p-5">
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 size-5 shrink-0" />
            <div className="text-sm">
              <p className="font-semibold">How knowledge is used</p>
              <p className="mt-1 text-muted-foreground">Each item is embedded into a 1,024-dimension vector and stored in Postgres with <span className="font-medium text-foreground">pgvector</span>. For every question, the closest items by cosine similarity are passed to the AI — it only answers from them.</p>
            </div>
          </div>
        </Card>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-1">
          <FilterChip active={filter === 'all'} onClick={() => setFilter('all')} label="All" count={all.length} />
          {(Object.keys(KNOWLEDGE_TYPES) as KnowledgeType[]).map((t) => (counts[t] ? <FilterChip key={t} active={filter === t} onClick={() => setFilter(t)} label={KNOWLEDGE_TYPES[t].plural} count={counts[t]} /> : null))}
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1 lg:w-60">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search knowledge" className="pl-9" aria-label="Search knowledge" />
          </div>
          {addMenu}
        </div>
      </div>

      <AnimatePresence>
        {pending.map((p) => (
          <motion.div key={p.id} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }}>
            <Card className="flex items-center gap-3 border-dashed p-4">
              <span className={cn('flex size-10 items-center justify-center rounded-xl', p.kind === 'url' ? 'bg-success-soft' : 'bg-chart-4/15')}>
                {p.progress >= 100 ? <CheckCircle2 className="size-5 text-success" /> : <Loader2 className="size-5 animate-spin" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold">{p.title}</span>
                  <Badge variant={p.progress >= 100 ? 'success' : 'info'}>{p.progress >= 100 ? 'Ready' : 'Processing'}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{p.stage}</p>
                <Progress value={p.progress} className="mt-2 h-1.5" />
              </div>
            </Card>
          </motion.div>
        ))}
      </AnimatePresence>

      {loading ? (
        <Card className="p-5"><ListSkeleton rows={5} /></Card>
      ) : !all.length && !pending.length ? (
        <Card>
          <EmptyState icon={BookOpen} title="Teach your agent" description="Add FAQs, services, prices and service areas, upload documents or crawl your website. The agent only answers from what you add here." action={addMenu} />
        </Card>
      ) : !shown.length ? (
        <Card><EmptyState compact icon={Search} title="No matching knowledge" description="Try another search or filter." action={<Button variant="outline" size="sm" onClick={() => { setQ(''); setFilter('all') }}>Clear filters</Button>} /></Card>
      ) : (
        <div className="space-y-6">
          {groups.map((g) => {
            const meta = KNOWLEDGE_TYPES[g.type]
            return (
              <section key={g.type}>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">{meta.plural}<span className="rounded-full bg-muted px-1.5 text-[11px] text-muted-foreground">{g.items.length}</span></h3>
                <Card className="divide-y divide-border/70">
                  {g.items.map((it) => (
                    <KnowledgeRow key={it.id} item={it} ro={ro} edited={edited.has(it.id)} onEdit={() => setEditor({ type: it.type, item: it })} onDelete={() => setDeleting(it)} />
                  ))}
                </Card>
              </section>
            )
          })}
        </div>
      )}

      <KnowledgeEditor
        state={editor}
        onClose={() => setEditor(null)}
        agentId={agent.id}
        onEdited={(id) => setEdited((s) => new Set(s).add(id))}
      />
      <UrlDialog open={urlOpen} onOpenChange={setUrlOpen} onCrawl={(u) => { setUrlOpen(false); void crawl(u) }} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this knowledge item?"
        description={<>“{deleting?.title}” and its embedding will be removed. The agent will stop using it immediately.</>}
        confirmLabel="Delete"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}

function FilterChip({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count: number }) {
  return (
    <button onClick={onClick} aria-pressed={active} className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium transition', active ? 'border-primary bg-primary-soft text-foreground' : 'border-border bg-surface text-muted-foreground hover:text-foreground')}>
      {label}<span className="text-[11px] tabular-nums opacity-80">{count}</span>
    </button>
  )
}

function KnowledgeRow({ item, ro, edited, onEdit, onDelete }: { item: KnowledgeItem; ro: boolean; edited: boolean; onEdit: () => void; onDelete: () => void }) {
  const meta = KNOWLEDGE_TYPES[item.type]
  const Icon = meta.icon
  return (
    <div className="flex items-start gap-3 p-4">
      <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', meta.tile)}><Icon className="size-4" /></span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold">{item.title}</span>
          {item.status === 'ready' ? <Badge variant="success"><CheckCircle2 />Ready</Badge> : item.status === 'processing' ? <Badge variant="info"><Loader2 className="animate-spin" />Processing</Badge> : <Badge variant="danger">Failed</Badge>}
          {edited && <Badge variant="warning">Edited — retrain</Badge>}
        </div>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{item.content}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          <span className="tabular-nums">{fmt.number(item.tokens)} tokens</span>
          <span>{item.embedding ? `${item.embedding.length}-d vector` : 'No embedding'}</span>
          <span>Added {fmt.relative(item.created_at)}</span>
          {item.source_url && <a href={item.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#2b6cb0] hover:underline dark:text-accent">{item.source_url.replace(/^https?:\/\//, '')}<ExternalLink className="size-3" /></a>}
        </div>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${item.title}`} disabled={ro}><MoreHorizontal /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={onEdit}><Pencil />Edit</DropdownMenuItem>
          <DropdownMenuItem destructive onSelect={onDelete}><Trash2 />Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function KnowledgeEditor({ state, onClose, agentId, onEdited }: { state: { type: KnowledgeType; item?: KnowledgeItem } | null; onClose: () => void; agentId: string; onEdited: (id: string) => void }) {
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [url, setUrl] = useState('')
  const add = useInvoke('knowledge', { invalidate: ['knowledge_items'], success: 'Added and embedded' })
  const update = useUpdate('knowledge_items', { success: 'Knowledge item updated' })
  useEffect(() => {
    if (state) {
      setTitle(state.item?.title ?? '')
      setContent(state.item?.content ?? '')
      setUrl(state.item?.source_url ?? '')
    }
  }, [state])
  const meta = state ? KNOWLEDGE_TYPES[state.type] : null
  const ph = state ? PLACEHOLDERS[state.type] ?? { title: '', content: '' } : { title: '', content: '' }
  const submit = () => {
    if (!state) return
    if (state.item) {
      const id = state.item.id
      update.mutate({ id, patch: { title, content, source_url: url || null, tokens: Math.ceil(content.length / 4) } }, { onSuccess: () => { onEdited(id); onClose() } })
    } else {
      add.mutate({ action: 'add', agentId, item: { type: state.type, title, content, source_url: url || null } }, { onSuccess: onClose })
    }
  }
  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={state?.item ? `Edit ${meta?.label.toLowerCase()}` : `Add ${meta?.label.toLowerCase()}`} description={state?.type === 'faq' ? 'Write the question the way customers ask it, and the answer you want given.' : 'Be specific — include prices, durations and conditions.'} size="lg">
        <DialogBody>
          <Field label={state?.type === 'faq' ? 'Question' : 'Title'} htmlFor="kb-title">
            <Input id="kb-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={ph.title} autoFocus />
          </Field>
          <Field label={state?.type === 'faq' ? 'Answer' : 'Content'} hint={`${content.length} characters · about ${Math.ceil(content.length / 4)} tokens`} htmlFor="kb-content">
            <Textarea id="kb-content" rows={7} value={content} onChange={(e) => setContent(e.target.value)} placeholder={ph.content} />
          </Field>
          {(state?.type === 'service' || state?.type === 'pricing' || state?.type === 'url' || state?.type === 'document') && (
            <Field label="Source link (optional)" htmlFor="kb-url">
              <Input id="kb-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
            </Field>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={!title.trim() || !content.trim()} loading={add.isPending || update.isPending}>{state?.item ? 'Save changes' : 'Add to knowledge base'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function UrlDialog({ open, onOpenChange, onCrawl }: { open: boolean; onOpenChange: (o: boolean) => void; onCrawl: (url: string) => void }) {
  const [url, setUrl] = useState('')
  const valid = /^(https?:\/\/)?[\w-]+(\.[\w-]+)+/.test(url.trim())
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Crawl a website" description="We’ll follow links on the same domain, extract the text and keep it in sync weekly." size="md">
        <DialogBody>
          <Field label="Website address" htmlFor="kb-crawl">
            <Input id="kb-crawl" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://yourbusiness.com.au" autoFocus onKeyDown={(e) => e.key === 'Enter' && valid && (onCrawl(url.trim()), setUrl(''))} />
          </Field>
          <CardContent className="rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">Up to 50 pages. Pages behind a login, PDFs and images are skipped.</CardContent>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!valid} onClick={() => { onCrawl(url.trim()); setUrl('') }}><Globe />Start crawling</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
