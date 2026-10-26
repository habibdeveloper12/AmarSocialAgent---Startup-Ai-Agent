// Publisher → Blog: AI-written, SEO-checked articles published to connected WordPress sites.
import { Bot, CalendarClock, CheckCircle2, Circle, ExternalLink, Globe, ImageIcon, Plus, Send, Sparkles, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { seoChecks } from '@shared/seo.ts'
import { AutopilotDialog } from './AutopilotDialog'
import type { BlogPost } from '@shared/types.ts'
import { useWorkspace } from '@/app/session'
import { ChannelIcon } from '@/components/channel'
import { EmptyState, ListSkeleton, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter, Sheet, SheetContent, Tooltip } from '@/components/ui/overlays'
import { Badge, Card, Field, Input, Textarea } from '@/components/ui/primitives'
import { useList, useRemove, useUpdate } from '@/data/hooks'
import { f } from '@shared/db.ts'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt } from '@/lib/utils'

export function BlogPage() {
  const { can, backend, workspaceId } = useWorkspace()
  const navigate = useNavigate()
  const sites = useList('channels', { filters: [f.eq('type', 'wordpress'), f.neq('status', 'disconnected')] })
  const posts = useList('blog_posts', { order: [{ column: 'created_at', ascending: false }] })
  const [writing, setWriting] = useState(false)
  const [editing, setEditing] = useState<BlogPost | null>(null)
  const [autopilotFor, setAutopilotFor] = useState<string | null>(null)
  const canWrite = can('publisher.draft')
  const siteName = (id: string) => sites.data?.find((s) => s.id === id)?.name ?? 'WordPress'

  if (sites.isLoading || posts.isLoading) return <Card className="p-4"><ListSkeleton rows={5} /></Card>
  if (!sites.data?.length) {
    return <Card><EmptyState icon={Globe} title="Connect your WordPress website" description="Publish AI-written, SEO-ready blog articles to your site — on autopilot or with your approval." action={<Button onClick={() => navigate('/channels')}><Plus /> Connect WordPress</Button>} /></Card>
  }

  const writeBtn = <Button disabled={!canWrite} onClick={() => setWriting(true)}><Sparkles /> Write with AI</Button>
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Articles for {sites.data.map((s) => s.name).join(', ')}</p>
        <div className="flex gap-2">
          {sites.data.map((s) => <Button key={s.id} variant="outline" onClick={() => setAutopilotFor(s.id)}><Bot /> Autopilot{sites.data!.length > 1 ? ` · ${s.name}` : ''}{(s.settings as { autopilot?: { enabled?: boolean } }).autopilot?.enabled && <Badge variant="success">On</Badge>}</Button>)}
          {canWrite ? writeBtn : <Tooltip content={permissionHint('publisher.draft')}><span tabIndex={0}>{writeBtn}</span></Tooltip>}
        </div>
      </div>
      {!posts.data?.length ? (
        <Card><EmptyState icon={Sparkles} title="No articles yet" description="Give the AI a topic. It writes a full SEO article using your business knowledge, then you review and publish." action={canWrite ? <Button onClick={() => setWriting(true)}><Sparkles /> Write your first article</Button> : undefined} /></Card>
      ) : (
        <Card className="divide-y divide-border/70">
          {posts.data.map((p) => (
            <button key={p.id} type="button" onClick={() => setEditing(p)} className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-muted/40">
              <ChannelIcon type="wordpress" size={32} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{p.title || p.topic}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {siteName(p.channel_id)} · {p.status === 'scheduled' && p.scheduled_at ? `Scheduled ${fmt.dateTime(p.scheduled_at)}` : p.published_at ? `Published ${fmt.relative(p.published_at)}` : `Created ${fmt.relative(p.created_at)}`}
                  {p.focus_keyword && ` · “${p.focus_keyword}”`}
                </span>
              </span>
              <SeoBadge score={p.seo_score} />
              <StatusBadge status={p.status} />
            </button>
          ))}
        </Card>
      )}
      <WriteDialog open={writing} onOpenChange={setWriting} sites={sites.data} onCreated={(p) => { setWriting(false); setEditing(p); void posts.refetch() }} backend={backend} workspaceId={workspaceId} />
      {autopilotFor && sites.data.find((s) => s.id === autopilotFor) && <AutopilotDialog key={autopilotFor} site={sites.data.find((s) => s.id === autopilotFor)!} open onOpenChange={(v) => !v && setAutopilotFor(null)} />}
      <ArticleEditor post={editing} onClose={() => setEditing(null)} onSaved={(p) => { setEditing(p); void posts.refetch() }} />
    </>
  )
}

function SeoBadge({ score }: { score: number }) {
  return <Badge variant={score >= 80 ? 'success' : score >= 60 ? 'warning' : 'danger'}>SEO {score}</Badge>
}

function WriteDialog({ open, onOpenChange, sites, onCreated, backend, workspaceId }: { open: boolean; onOpenChange: (v: boolean) => void; sites: { id: string; name: string }[]; onCreated: (p: BlogPost) => void; backend: ReturnType<typeof useWorkspace>['backend']; workspaceId: string }) {
  const [channelId, setChannelId] = useState(sites[0]?.id ?? '')
  const [topic, setTopic] = useState('')
  const [keyword, setKeyword] = useState('')
  const [words, setWords] = useState('1200')
  const [tone, setTone] = useState('friendly and expert')
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try {
      const p = await backend.invoke<BlogPost>('wordpress', { step: 'generate', workspaceId, channelId: channelId || sites[0].id, topic, keyword, words: Number(words), tone })
      toast.success('Article written', { description: 'Review it, add a featured image and publish.' })
      setTopic('')
      setKeyword('')
      onCreated(p)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Couldn’t write the article')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent size="md" title="Write an article with AI" description="Uses your knowledge base for real details, links to your existing articles and follows SEO best practice.">
        <DialogBody>
          {sites.length > 1 && <Field label="Website"><Select value={channelId} onValueChange={setChannelId} aria-label="Website" options={sites.map((s) => ({ value: s.id, label: s.name }))} /></Field>}
          <Field label="Topic" hint="What should the article be about? Be specific." htmlFor="bp-topic"><Textarea id="bp-topic" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="How much do solar batteries cost in Sydney in 2026, and are they worth it?" className="min-h-20" /></Field>
          <Field label="Focus keyword (optional)" hint="Leave blank and the AI picks one." htmlFor="bp-kw"><Input id="bp-kw" value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="solar battery cost sydney" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Length"><Select value={words} onValueChange={setWords} aria-label="Length" options={[{ value: '800', label: 'Short (~800 words)' }, { value: '1200', label: 'Standard (~1,200)' }, { value: '1800', label: 'Long (~1,800)' }]} /></Field>
            <Field label="Tone"><Select value={tone} onValueChange={setTone} aria-label="Tone" options={['friendly and expert', 'professional', 'casual and conversational', 'authoritative'].map((t) => ({ value: t, label: t[0].toUpperCase() + t.slice(1) }))} /></Field>
          </div>
          {busy && <p className="text-sm text-muted-foreground">Writing — this usually takes 20–60 seconds…</p>}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={run} loading={busy} disabled={topic.trim().length < 3}><Sparkles /> Write article</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ArticleEditor({ post, onClose, onSaved }: { post: BlogPost | null; onClose: () => void; onSaved: (p: BlogPost) => void }) {
  return (
    <Sheet open={!!post} onOpenChange={(o) => !o && onClose()}>
      <SheetContent width="max-w-3xl" title={post?.title || 'Article'} description="Edit, check SEO and publish to WordPress.">
        {post && <EditorBody key={post.id} post={post} onSaved={onSaved} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  )
}

function EditorBody({ post, onSaved, onClose }: { post: BlogPost; onSaved: (p: BlogPost) => void; onClose: () => void }) {
  const { backend, workspaceId, can } = useWorkspace()
  const update = useUpdate('blog_posts')
  const remove = useRemove('blog_posts', { success: 'Article deleted' })
  const media = useList('media_assets', { filters: [f.eq('type', 'image')], order: [{ column: 'created_at', ascending: false }], limit: 24 })
  const [d, setD] = useState(post)
  const [preview, setPreview] = useState(true)
  const [when, setWhen] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const set = (patch: Partial<BlogPost>) => setD((x) => ({ ...x, ...patch }))
  const seo = useMemo(() => seoChecks({ title: d.title, slug: d.slug, metaTitle: d.meta_title, metaDescription: d.meta_description, focusKeyword: d.focus_keyword, content: d.content, featuredImageUrl: d.featured_image_url }), [d])
  const canEdit = can('publisher.draft')
  const live = post.status === 'published'

  const save = async () => {
    const saved = await update.mutateAsync({ id: d.id, patch: { title: d.title, slug: d.slug, meta_title: d.meta_title, meta_description: d.meta_description, focus_keyword: d.focus_keyword, excerpt: d.excerpt, content: d.content, categories: d.categories, tags: d.tags, featured_image_url: d.featured_image_url, featured_image_alt: d.featured_image_alt, seo_score: seo.score, updated_at: new Date().toISOString() } })
    return saved
  }
  const publish = async (at: string | null) => {
    setBusy(at ? 'schedule' : 'publish')
    try {
      await save()
      const p = await backend.invoke<BlogPost>('wordpress', { step: 'publish', workspaceId, id: d.id, when: at })
      toast.success(p.status === 'scheduled' ? 'Scheduled on WordPress' : live ? 'Updated on WordPress' : 'Published on WordPress', { action: p.url ? { label: 'View', onClick: () => window.open(p.url!, '_blank') } : undefined })
      onSaved(p)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Publishing failed', { duration: 10000 })
    } finally {
      setBusy(null)
    }
  }

  return (
    <fieldset disabled={!canEdit} className="contents">
      <div className="grid gap-6 p-5 lg:grid-cols-[1fr_240px]">
        <div className="min-w-0 space-y-4">
          {post.error && <p className="rounded-xl bg-danger-soft p-3 text-sm">{post.error}</p>}
          <Field label="Title" htmlFor="ed-title"><Input id="ed-title" value={d.title} onChange={(e) => set({ title: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Focus keyword" htmlFor="ed-kw"><Input id="ed-kw" value={d.focus_keyword} onChange={(e) => set({ focus_keyword: e.target.value })} /></Field>
            <Field label="URL slug" htmlFor="ed-slug"><Input id="ed-slug" value={d.slug} onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-') })} /></Field>
          </div>
          <Field label="SEO title" hint={`${d.meta_title.length}/60`} htmlFor="ed-mt"><Input id="ed-mt" value={d.meta_title} onChange={(e) => set({ meta_title: e.target.value })} /></Field>
          <Field label="Meta description" hint={`${d.meta_description.length}/155`} htmlFor="ed-md"><Textarea id="ed-md" value={d.meta_description} onChange={(e) => set({ meta_description: e.target.value })} className="min-h-16" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Categories" hint="Comma separated" htmlFor="ed-cat"><Input id="ed-cat" value={d.categories.join(', ')} onChange={(e) => set({ categories: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></Field>
            <Field label="Tags" hint="Comma separated" htmlFor="ed-tags"><Input id="ed-tags" value={d.tags.join(', ')} onChange={(e) => set({ tags: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></Field>
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-sm font-medium">Article</span>
              <div className="flex gap-1 text-xs">
                <button type="button" onClick={() => setPreview(true)} className={cn('rounded-md px-2 py-1', preview ? 'bg-muted font-semibold' : 'text-muted-foreground')}>Preview</button>
                <button type="button" onClick={() => setPreview(false)} className={cn('rounded-md px-2 py-1', !preview ? 'bg-muted font-semibold' : 'text-muted-foreground')}>HTML</button>
              </div>
            </div>
            {preview
              ? <div className="prose-sm max-h-[480px] overflow-y-auto rounded-xl border border-border p-4 text-sm leading-6 [&_a]:text-[#2b6cb0] [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:mt-3 [&_h3]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:my-2" dangerouslySetInnerHTML={{ __html: sanitise(d.content) }} />
              : <Textarea value={d.content} onChange={(e) => set({ content: e.target.value })} className="min-h-[480px] font-mono text-xs" aria-label="Article HTML" />}
          </div>
        </div>

        <aside className="space-y-4">
          <Card className="p-4">
            <div className="flex items-center justify-between"><span className="text-sm font-semibold">SEO score</span><SeoBadge score={seo.score} /></div>
            <ul className="mt-3 space-y-1.5 text-xs">
              {seo.checks.map((c) => <li key={c.id} className="flex items-start gap-1.5">{c.ok ? <CheckCircle2 className="mt-px size-3.5 shrink-0 text-[#1f6e4a] dark:text-[#7fd8ad]" /> : <Circle className="mt-px size-3.5 shrink-0 text-muted-foreground" />}<span className={c.ok ? '' : 'text-muted-foreground'}>{c.label}</span></li>)}
            </ul>
          </Card>
          <Card className="space-y-2 p-4">
            <span className="flex items-center gap-1.5 text-sm font-semibold"><ImageIcon className="size-4" /> Featured image</span>
            {d.featured_image_url && <img src={d.featured_image_url} alt={d.featured_image_alt} className="aspect-video w-full rounded-lg object-cover" />}
            <div className="grid grid-cols-4 gap-1.5">
              {(media.data ?? []).slice(0, 12).map((m) => (
                <button key={m.id} type="button" onClick={() => set({ featured_image_url: m.url, featured_image_alt: d.featured_image_alt || m.alt_text })} className={cn('aspect-square overflow-hidden rounded-md ring-offset-1', d.featured_image_url === m.url && 'ring-2 ring-primary')} aria-label={`Use ${m.name}`}>
                  <img src={m.url} alt="" className="size-full object-cover" />
                </button>
              ))}
            </div>
            {!media.data?.length && <p className="text-xs text-muted-foreground">Upload images in Publisher → Media library.</p>}
            <Input aria-label="Image alt text" placeholder="Alt text" value={d.featured_image_alt} onChange={(e) => set({ featured_image_alt: e.target.value })} />
          </Card>
          <Card className="space-y-2 p-4">
            <span className="flex items-center gap-1.5 text-sm font-semibold"><CalendarClock className="size-4" /> Publish</span>
            {post.url && <a href={post.url} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs text-[#2b6cb0] hover:underline dark:text-accent"><ExternalLink className="size-3" /> View on site</a>}
            <Button className="w-full" loading={busy === 'publish'} disabled={!!busy} onClick={() => publish(null)}><Send /> {live ? 'Update on site' : 'Publish now'}</Button>
            {!live && (
              <>
                <Input type="datetime-local" aria-label="Schedule date and time" value={when} onChange={(e) => setWhen(e.target.value)} />
                <Button variant="outline" className="w-full" loading={busy === 'schedule'} disabled={!when || !!busy} onClick={() => publish(new Date(when).toISOString())}>Schedule</Button>
              </>
            )}
            <Button variant="ghost" className="w-full" disabled={!!busy} onClick={async () => { const p = await save(); toast.success('Draft saved'); onSaved(p) }}>Save draft</Button>
            {!live && <Button variant="ghost" className="w-full text-danger" disabled={!!busy} onClick={() => remove.mutate(post.id, { onSuccess: onClose })}><Trash2 /> Delete</Button>}
          </Card>
        </aside>
      </div>
    </fieldset>
  )
}

/** Preview only: strips scripts, event handlers and iframes from AI/edited HTML. */
function sanitise(html: string) {
  return html.replace(/<(script|style|iframe|object|embed)[\s\S]*?<\/\1>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '').replace(/javascript:/gi, '')
}
