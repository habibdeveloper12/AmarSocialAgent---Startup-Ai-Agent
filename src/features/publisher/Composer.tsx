// Composer: write once, customise per channel, preview live, then post / schedule / queue / save.

import { format } from 'date-fns'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle, ArrowLeft, CalendarClock, CheckCircle2, Clapperboard, Film, GalleryHorizontal, Image as ImageIcon, ListOrdered, MessageSquare,
  MessageSquareWarning, Repeat, RotateCcw, Save, Send, Smartphone, Sparkles, Zap,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { CHANNELS, type PostType } from '@shared/channels.ts'
import type { MediaAsset, Post, PostStatus } from '@shared/types.ts'
import { ChannelIcon } from '@/components/channel'
import { EmptyState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/form-controls'
import { Tooltip } from '@/components/ui/overlays'
import { Card, CardContent, CardHeader, CardTitle, Input, Label, Skeleton, Textarea } from '@/components/ui/primitives'
import { useWorkspace } from '@/app/session'
import { useInsert, useRemove, useUpdate } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt } from '@/lib/utils'
import type { PostActions } from './actions'
import { AiAssistant } from './AiAssistant'
import { ChannelPicker } from './ChannelPicker'
import {
  POST_TYPES, bestTimeSlots, channelUsable, combineDateTime, limitState, nextFreeSlot, nextOccurrence, postTypeSupport, slotLabel, type PublisherData,
} from './lib'
import { AssetEditDialog, CropDialog, DropZone, MediaPickerDialog, SortableMediaStrip } from './media'
import { PlatformPreview, XCounter } from './PlatformPreview'
import { PublishResultsDialog } from './PublishResultsDialog'

const TYPE_ICON: Record<PostType, typeof ImageIcon> = { feed: ImageIcon, reel: Clapperboard, story: Smartphone, carousel: GalleryHorizontal, thread: ListOrdered, video: Film }

interface Draft {
  channelIds: string[]
  body: string
  overrides: Record<string, string>
  postType: PostType
  mediaIds: string[]
  firstComment: string
  date: string
  time: string
  timeTouched: boolean
  recurrence: Post['recurrence']
}

export function ComposerPage({ data, actions }: { data: PublisherData; actions: PostActions }) {
  const { postId } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const sourceId = postId ?? params.get('duplicate')
  const source = sourceId ? data.posts.find((p) => p.id === sourceId) : undefined

  if (data.isLoading || data.mediaLoading) return <ComposerSkeleton />
  if (sourceId && !source) {
    return <Card><EmptyState icon={AlertCircle} title="Post not found" description="It may have been deleted." action={<Button onClick={() => navigate('/publisher/compose')}>Start a new post</Button>} /></Card>
  }

  const editing = !!postId && !!source && source.status !== 'published'
  const initial = buildInitial(data, source, params)
  return <ComposerForm key={`${sourceId ?? 'new'}-${params.toString()}`} data={data} actions={actions} initial={initial} editingPost={editing ? source! : null} publishedSource={!!postId && source?.status === 'published'} />
}

function buildInitial(data: PublisherData, source: Post | undefined, params: URLSearchParams): Draft {
  const slots = bestTimeSlots(data.targets)
  const dateParam = params.get('date')
  let when = nextFreeSlot(slots, data.posts)
  if (dateParam) {
    const [y, m, d] = dateParam.split('-').map(Number)
    when = new Date(y, m - 1, d, slots[0]?.hour ?? 9, 0)
    if (when < new Date()) when = new Date(Date.now() + 60 * 60 * 1000)
  }
  if (source) {
    const targets = data.targetsByPost.get(source.id) ?? []
    const sched = source.scheduled_at && new Date(source.scheduled_at) > new Date() ? new Date(source.scheduled_at) : when
    return {
      channelIds: targets.map((t) => t.channel_id).filter((id) => { const c = data.channelById.get(id); return c && channelUsable(c) }),
      body: source.body,
      overrides: Object.fromEntries(targets.filter((t) => t.body_override != null).map((t) => [t.channel_id, t.body_override!])),
      postType: source.post_type,
      mediaIds: source.media_ids.filter((id) => data.mediaById.has(id)),
      firstComment: source.first_comment ?? '',
      date: format(sched, 'yyyy-MM-dd'),
      time: format(sched, 'HH:mm'),
      timeTouched: !!source.scheduled_at,
      recurrence: source.recurrence,
    }
  }
  const usable = data.channels.filter(channelUsable)
  const mediaParam = params.get('media')
  return {
    channelIds: usable.filter((c) => ['facebook', 'instagram'].includes(c.type)).map((c) => c.id).slice(0, 2),
    body: '',
    overrides: {},
    postType: 'feed',
    mediaIds: mediaParam && data.mediaById.has(mediaParam) ? [mediaParam] : [],
    firstComment: '',
    date: format(when, 'yyyy-MM-dd'),
    time: format(when, 'HH:mm'),
    timeTouched: !!dateParam,
    recurrence: 'none',
  }
}

function ComposerForm({ data, actions, initial, editingPost, publishedSource }: { data: PublisherData; actions: PostActions; initial: Draft; editingPost: Post | null; publishedSource: boolean }) {
  const navigate = useNavigate()
  const { user, workspace, can } = useWorkspace()
  const canDraft = can('publisher.draft')
  const canApprove = can('publisher.approve')
  const [d, setD] = useState<Draft>(initial)
  const [tab, setTab] = useState<string>('all')
  const [previewId, setPreviewId] = useState<string | null>(initial.channelIds[0] ?? null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [cropping, setCropping] = useState<MediaAsset | null>(null)
  const [editingAsset, setEditingAsset] = useState<MediaAsset | null>(null)
  const [saving, setSaving] = useState<string | null>(null)
  const [resultsFor, setResultsFor] = useState<string | null>(null)
  const [showFirstComment, setShowFirstComment] = useState(!!initial.firstComment)
  const textRef = useRef<HTMLTextAreaElement>(null)

  const insertPost = useInsert('posts')
  const insertTargets = useInsert('post_targets')
  const updatePost = useUpdate('posts')
  const updateTarget = useUpdate('post_targets')
  const removeTarget = useRemove('post_targets')

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))
  const selected = d.channelIds.map((id) => data.channelById.get(id)).filter((c): c is NonNullable<typeof c> => !!c)
  const types = selected.map((c) => c.type)
  const media = d.mediaIds.map((id) => data.mediaById.get(id)).filter((m): m is MediaAsset => !!m)
  const textFor = (channelId: string) => d.overrides[channelId] ?? d.body

  // Keep tab/preview pointing at a selected channel.
  useEffect(() => {
    if (tab !== 'all' && !d.channelIds.includes(tab)) setTab('all')
    if (!previewId || !d.channelIds.includes(previewId)) setPreviewId(d.channelIds[0] ?? null)
  }, [d.channelIds, tab, previewId])
  useEffect(() => {
    if (tab !== 'all') setPreviewId(tab)
  }, [tab])

  const slots = useMemo(() => bestTimeSlots(data.targets, d.channelIds), [data.targets, d.channelIds])

  // ─── Validation ──────────────────────────────────────────────────────────
  const issues = useMemo(() => {
    const out: { level: 'error' | 'warn'; text: string }[] = []
    if (!selected.length) out.push({ level: 'error', text: 'Choose at least one channel' })
    if (!d.body.trim() && !media.length && !Object.values(d.overrides).some((v) => v.trim())) out.push({ level: 'error', text: 'Write a caption or add media' })
    const support = postTypeSupport(types, d.postType)
    if (selected.length && !support.ok) out.push({ level: 'error', text: `${POST_TYPES.find((t) => t.value === d.postType)!.label} isn’t supported by ${support.unsupported.map((t) => CHANNELS[t].shortLabel).join(', ')}` })
    for (const c of selected) {
      const lim = CHANNELS[c.type].charLimit
      const len = textFor(c.id).length
      if (lim && len > lim && !(c.type === 'x' && d.postType === 'thread')) out.push({ level: 'error', text: `${CHANNELS[c.type].shortLabel} text is ${fmt.number(len - lim)} characters over the ${fmt.number(lim)} limit` })
    }
    const hasVideo = media.some((m) => m.type === 'video')
    if (types.includes('instagram') && !media.length) out.push({ level: 'error', text: 'Instagram posts need at least one image or video' })
    if (types.includes('pinterest') && !media.some((m) => m.type === 'image')) out.push({ level: 'error', text: 'Pinterest pins need an image' })
    if ((types.includes('tiktok') || types.includes('youtube')) && !hasVideo) out.push({ level: 'error', text: `${types.includes('tiktok') ? 'TikTok' : 'YouTube'} needs a video` })
    if ((d.postType === 'reel' || d.postType === 'video') && !hasVideo) out.push({ level: 'error', text: `${d.postType === 'reel' ? 'Reels' : 'Video posts'} need a video` })
    if (d.postType === 'carousel' && media.length < 2) out.push({ level: 'error', text: 'Carousels need at least 2 images' })
    if (media.length > 10) out.push({ level: 'error', text: 'Use 10 media files or fewer' })
    if (media.some((m) => m.type === 'image' && !m.alt_text)) out.push({ level: 'warn', text: 'Some images have no alt text' })
    for (const c of selected) if (c.status === 'expiring') out.push({ level: 'warn', text: `${c.name}’s connection expires soon` })
    if (/#fail\b/i.test(d.body)) out.push({ level: 'warn', text: 'Contains #fail — the demo API will return a temporary error' })
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, d, media, types])
  const blocking = issues.filter((i) => i.level === 'error')
  const draftBlocking = !selected.length ? [{ text: 'Choose at least one channel' }] : []

  // ─── Persist ─────────────────────────────────────────────────────────────
  async function persist(status: PostStatus, scheduledAt: string | null): Promise<Post> {
    const overrides = Object.fromEntries(Object.entries(d.overrides).filter(([id, v]) => d.channelIds.includes(id) && v !== d.body))
    const patch: Partial<Post> = {
      body: d.body, post_type: d.postType, status, scheduled_at: scheduledAt, media_ids: d.mediaIds, first_comment: d.firstComment.trim() || null,
      recurrence: d.recurrence, error: null,
      approved_by: status === 'scheduled' ? (canApprove ? user?.id ?? null : editingPost?.approved_by ?? null) : status === 'approved' ? editingPost?.approved_by ?? null : null,
      approval_note: status === 'draft' ? editingPost?.approval_note ?? null : null,
    }
    const targetStatus = status === 'scheduled' ? 'scheduled' : 'pending'
    let post: Post
    if (editingPost) {
      post = await updatePost.mutateAsync({ id: editingPost.id, patch })
      const existing = data.targetsByPost.get(editingPost.id) ?? []
      for (const t of existing) {
        if (!d.channelIds.includes(t.channel_id)) await removeTarget.mutateAsync(t.id)
        else await updateTarget.mutateAsync({ id: t.id, patch: { body_override: overrides[t.channel_id] ?? null, status: t.status === 'published' ? 'published' : targetStatus, error: null, attempts: 0 } })
      }
      const fresh = selected.filter((c) => !existing.some((t) => t.channel_id === c.id))
      if (fresh.length) await insertTargets.mutateAsync(fresh.map((c) => targetRow(post.id, c.id, c.type, overrides[c.id] ?? null, targetStatus)))
    } else {
      ;[post] = await insertPost.mutateAsync({ ...patch, created_by: user?.id ?? null, tags: [] })
      await insertTargets.mutateAsync(selected.map((c) => targetRow(post.id, c.id, c.type, overrides[c.id] ?? null, targetStatus)))
    }
    return post
  }

  async function withSaving(key: string, fn: () => Promise<void>) {
    setSaving(key)
    try {
      await fn()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save the post')
    } finally {
      setSaving(null)
    }
  }

  const scheduledDate = combineDateTime(d.date, d.time)
  const inPast = scheduledDate.getTime() < Date.now()

  const saveDraft = () => withSaving('draft', async () => {
    await persist('draft', d.timeTouched ? scheduledDate.toISOString() : null)
    toast.success('Draft saved')
    navigate('/publisher/list?status=draft')
  })
  const schedule = (when: Date, label: string) => withSaving(label, async () => {
    if (when.getTime() < Date.now()) return void toast.error('Pick a time in the future')
    const status: PostStatus = canApprove ? 'scheduled' : 'pending_approval'
    await persist(status, when.toISOString())
    toast.success(status === 'scheduled' ? `Scheduled for ${fmt.date(when.toISOString(), 'EEE d MMM, h:mm a')}` : 'Submitted for approval', {
      description: status === 'pending_approval' ? 'A manager will review it before it’s scheduled.' : d.recurrence !== 'none' ? `Repeats ${d.recurrence}` : undefined,
    })
    navigate('/publisher')
  })
  const queue = () => {
    const when = nextFreeSlot(slots, data.posts, editingPost?.id)
    return schedule(when, 'queue')
  }
  const postNow = () => withSaving('now', async () => {
    const post = await persist('scheduled', new Date().toISOString())
    setResultsFor(post.id)
    await actions.publishNow(post)
  })

  // ─── Text helpers ────────────────────────────────────────────────────────
  const activeText = tab === 'all' ? d.body : textFor(tab)
  const setActiveText = (v: string) => (tab === 'all' ? set('body', v) : setD((x) => ({ ...x, overrides: { ...x.overrides, [tab]: v } })))
  const insertAtCursor = (s: string) => {
    const el = textRef.current
    const cur = activeText
    if (!el) return setActiveText(cur ? `${cur}\n\n${s}` : s)
    const start = el.selectionStart ?? cur.length
    const end = el.selectionEnd ?? cur.length
    const sep = start > 0 && !/\s$/.test(cur.slice(0, start)) ? ' ' : ''
    setActiveText(cur.slice(0, start) + sep + s + cur.slice(end))
  }
  const activeChannel = tab === 'all' ? null : data.channelById.get(tab)
  const previewChannel = previewId ? data.channelById.get(previewId) : undefined

  const disabledAll = !canDraft
  const busy = !!saving || actions.publishing

  return (
    <div className="pb-24 lg:pb-0">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)}><ArrowLeft /> Back</Button>
        <h2 className="text-lg font-semibold tracking-tight">{editingPost ? 'Edit post' : publishedSource ? 'Reuse published post' : 'Create post'}</h2>
        {editingPost && <span className="text-xs text-muted-foreground">Last saved {fmt.relative(editingPost.created_at)}</span>}
      </div>

      {editingPost?.approval_note && editingPost.status === 'draft' && (
        <div className="mb-4 flex gap-2.5 rounded-xl border border-warning/40 bg-warning-soft p-3 text-sm">
          <MessageSquareWarning className="mt-0.5 size-4 shrink-0" />
          <div><b>Changes requested:</b> {editingPost.approval_note}</div>
        </div>
      )}
      {publishedSource && (
        <div className="mb-4 rounded-xl border border-accent/40 bg-accent-soft p-3 text-sm">This post is already published, so saving creates a new post. The original stays as it is.</div>
      )}
      {!canDraft && (
        <div className="mb-4 rounded-xl border border-border bg-muted p-3 text-sm text-muted-foreground">{permissionHint('publisher.draft')} to create posts. You can still explore the composer.</div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
        {/* ── Editor column ── */}
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader className="pb-2"><CardTitle>Channels</CardTitle></CardHeader>
            <CardContent><ChannelPicker channels={data.channels} selected={d.channelIds} onChange={(ids) => set('channelIds', ids)} disabled={disabledAll} /></CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle>Post type</CardTitle></CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {POST_TYPES.map((t) => {
                  const sup = postTypeSupport(types, t.value)
                  const Icon = TYPE_ICON[t.value]
                  const on = d.postType === t.value
                  const reason = !sup.ok ? `Not supported by ${sup.unsupported.map((x) => CHANNELS[x].shortLabel).join(', ')}` : t.hint
                  return (
                    <Tooltip key={t.value} content={reason}>
                      <span className="block">
                        <button type="button" disabled={disabledAll || (!sup.ok && !on)} onClick={() => set('postType', t.value)} aria-pressed={on}
                          className={cn('flex w-full flex-col items-center gap-1 rounded-xl border px-1 py-2.5 text-[11.5px] font-medium transition disabled:cursor-not-allowed disabled:opacity-40',
                            on ? (sup.ok ? 'border-primary bg-primary-soft' : 'border-danger bg-danger-soft') : 'border-border hover:bg-muted')}>
                          <Icon className="size-4" />
                          <span className="text-center leading-tight">{t.label}</span>
                        </button>
                      </span>
                    </Tooltip>
                  )
                })}
              </div>
              {selected.length > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">Only types every selected channel supports are available. Hover a disabled type to see which channel blocks it.</p>
              )}
            </CardContent>
          </Card>

          <DropZone onUploaded={(a) => set('mediaIds', [...d.mediaIds, ...a.map((x) => x.id)])} disabled={disabledAll}>
            <Card>
              <div className="flex items-center gap-1 overflow-x-auto border-b border-border px-3 pt-3" role="tablist" aria-label="Customise per channel">
                <TabBtn active={tab === 'all'} onClick={() => setTab('all')}>
                  <Sparkles className="size-3.5" /> All channels
                </TabBtn>
                {selected.map((c) => {
                  const lim = CHANNELS[c.type].charLimit
                  const st = limitState(textFor(c.id).length, lim)
                  const custom = d.overrides[c.id] != null && d.overrides[c.id] !== d.body
                  return (
                    <TabBtn key={c.id} active={tab === c.id} onClick={() => setTab(c.id)}>
                      <ChannelIcon type={c.type} size={16} rounded="full" />
                      {CHANNELS[c.type].shortLabel}
                      {custom && <span className="size-1.5 rounded-full bg-accent" aria-label="Customised" />}
                      {st.over && <AlertCircle className="size-3.5 text-danger" aria-label="Over the limit" />}
                    </TabBtn>
                  )
                })}
              </div>
              <div className="space-y-3 p-4">
                {activeChannel && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>{d.overrides[activeChannel.id] != null ? `Custom text for ${activeChannel.name}` : `Using the main text. Start typing to customise it for ${CHANNELS[activeChannel.type].shortLabel}.`}</span>
                    {d.overrides[activeChannel.id] != null && (
                      <button type="button" className="inline-flex items-center gap-1 font-semibold text-[#2b6cb0] hover:underline dark:text-accent" onClick={() => setD((x) => { const o = { ...x.overrides }; delete o[activeChannel.id]; return { ...x, overrides: o } })}>
                        <RotateCcw className="size-3" /> Reset to main text
                      </button>
                    )}
                  </div>
                )}
                <Textarea
                  ref={textRef}
                  value={activeText}
                  onChange={(e) => setActiveText(e.target.value)}
                  disabled={disabledAll}
                  rows={7}
                  className="min-h-[170px] text-[15px]"
                  placeholder={tab === 'all' ? 'What would you like to share? Write once — then fine-tune for each channel in the tabs above.' : `Write a version just for ${activeChannel ? CHANNELS[activeChannel.type].shortLabel : 'this channel'}…`}
                  aria-label={tab === 'all' ? 'Post text for all channels' : `Post text for ${activeChannel?.name}`}
                />
                <CharCounters selected={selected} textFor={textFor} active={tab} postType={d.postType} />

                <div>
                  <Label className="mb-2 block">Media</Label>
                  <SortableMediaStrip
                    items={media}
                    disabled={disabledAll}
                    onReorder={(ids) => set('mediaIds', ids)}
                    onRemove={(id) => set('mediaIds', d.mediaIds.filter((x) => x !== id))}
                    onCrop={setCropping}
                    onEdit={setEditingAsset}
                    onAdd={() => setPickerOpen(true)}
                  />
                  <p className="mt-1.5 text-[11px] text-muted-foreground">Drag to reorder · Drop files here to upload · Images are resized to 1280px</p>
                </div>

                <AnimatePresence initial={false}>
                  {showFirstComment ? (
                    <motion.div key="fc" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                      <Label htmlFor="first-comment" className="mb-1.5 block">First comment</Label>
                      <Textarea id="first-comment" value={d.firstComment} onChange={(e) => set('firstComment', e.target.value)} rows={2} className="min-h-[60px]" placeholder="Posted as the first comment — great for hashtags and links." disabled={disabledAll} />
                    </motion.div>
                  ) : (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setShowFirstComment(true)} disabled={disabledAll}><MessageSquare /> Add first comment</Button>
                  )}
                </AnimatePresence>
              </div>
            </Card>
          </DropZone>

          {/* Scheduling */}
          <Card>
            <CardHeader className="pb-2">
              <div>
                <CardTitle className="flex items-center gap-2"><CalendarClock className="size-4" /> When to publish</CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">Times are in your local time{workspace.timezone ? ` · workspace: ${workspace.timezone}` : ''}.</p>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Zap className="size-3.5 text-primary" /> Best times from your past posts</div>
                <div className="flex flex-wrap gap-1.5">
                  {slots.map((s, i) => {
                    const when = nextOccurrence(s)
                    const active = d.date === format(when, 'yyyy-MM-dd') && d.time === format(when, 'HH:mm')
                    return (
                      <motion.button key={`${s.weekday}-${s.hour}`} type="button" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0, transition: { delay: i * 0.05 } }}
                        onClick={() => setD((x) => ({ ...x, date: format(when, 'yyyy-MM-dd'), time: format(when, 'HH:mm'), timeTouched: true }))}
                        className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition', active ? 'border-transparent bg-primary text-dark' : 'border-border bg-surface hover:border-primary hover:bg-primary-soft')}>
                        {i === 0 && <Sparkles className="size-3" />}
                        {slotLabel(s)}
                        {s.samples > 0 && <span className={cn('font-normal', active ? 'text-dark/70' : 'text-muted-foreground')}>{fmt.percent(s.score, 1)} eng.</span>}
                      </motion.button>
                    )
                  })}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="date">Date</Label>
                  <Input id="date" type="date" value={d.date} min={format(new Date(), 'yyyy-MM-dd')} onChange={(e) => setD((x) => ({ ...x, date: e.target.value, timeTouched: true }))} disabled={disabledAll} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="time">Time</Label>
                  <Input id="time" type="time" step={300} value={d.time} onChange={(e) => setD((x) => ({ ...x, time: e.target.value, timeTouched: true }))} disabled={disabledAll} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="recurrence" className="flex items-center gap-1"><Repeat className="size-3.5" /> Repeat</Label>
                  <Select id="recurrence" value={d.recurrence} onValueChange={(v) => set('recurrence', v as Draft['recurrence'])} disabled={disabledAll}
                    options={[{ value: 'none', label: 'Doesn’t repeat' }, { value: 'daily', label: 'Daily' }, { value: 'weekly', label: `Weekly on ${format(scheduledDate, 'EEEE')}` }, { value: 'monthly', label: `Monthly on the ${format(scheduledDate, 'do')}` }]} />
                </div>
              </div>
              {inPast && <p className="flex items-center gap-1.5 text-xs text-[#a3271e] dark:text-[#ff9b92]"><AlertCircle className="size-3.5" /> That time has passed — pick a future time or use Post now.</p>}
              {!canApprove && canDraft && <p className="text-xs text-muted-foreground">Scheduled posts from your role go to a manager for approval first.</p>}
            </CardContent>
          </Card>
        </div>

        {/* ── Preview column ── */}
        <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card className="overflow-hidden">
            <div className="flex items-center gap-2 border-b border-border/70 px-4 py-2.5">
              <span className="text-sm font-semibold">Preview</span>
              <div className="ml-auto flex gap-1 overflow-x-auto">
                {selected.map((c) => (
                  <Tooltip key={c.id} content={c.name}>
                    <button type="button" onClick={() => setPreviewId(c.id)} aria-label={`Preview on ${c.name}`} aria-pressed={previewId === c.id} className={cn('rounded-full p-0.5 transition', previewId === c.id ? 'ring-2 ring-primary' : 'opacity-60 hover:opacity-100')}>
                      <ChannelIcon type={c.type} size={24} rounded="full" />
                    </button>
                  </Tooltip>
                ))}
              </div>
            </div>
            <div className="max-h-[70vh] overflow-y-auto bg-muted/50 p-4">
              {previewChannel ? (
                <motion.div key={`${previewChannel.id}-${d.postType}`} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.2 }}>
                  <PlatformPreview
                    type={previewChannel.type}
                    name={previewChannel.name}
                    handle={previewChannel.handle}
                    avatarUrl={previewChannel.avatar_url}
                    followers={previewChannel.followers}
                    text={textFor(previewChannel.id)}
                    media={media}
                    postType={d.postType}
                    firstComment={d.firstComment.trim() || null}
                    when={d.timeTouched ? scheduledDate.toISOString() : null}
                  />
                </motion.div>
              ) : (
                <EmptyState compact icon={Smartphone} title="Pick a channel" description="Your live preview appears here, styled like each platform." />
              )}
            </div>
          </Card>

          <AiAssistant
            text={activeText}
            targetLabel={activeChannel ? `${CHANNELS[activeChannel.type].shortLabel} version` : 'Main text'}
            disabled={disabledAll}
            onInsert={insertAtCursor}
            onReplace={setActiveText}
          />

          {issues.length > 0 && (
            <Card className="p-3">
              <ul className="space-y-1.5">
                {issues.map((i) => (
                  <li key={i.text} className="flex items-start gap-2 text-xs">
                    {i.level === 'error' ? <AlertCircle className="mt-px size-3.5 shrink-0 text-danger" /> : <AlertCircle className="mt-px size-3.5 shrink-0 text-warning" />}
                    <span className={i.level === 'error' ? 'text-foreground' : 'text-muted-foreground'}>{i.text}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {!issues.length && selected.length > 0 && (
            <div className="flex items-center gap-2 rounded-xl bg-success-soft px-3 py-2 text-xs font-medium"><CheckCircle2 className="size-4 text-success" /> Ready to publish on {selected.length} channel{selected.length === 1 ? '' : 's'}</div>
          )}
        </div>
      </div>

      {/* ── Action bar ── */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border/70 bg-surface/90 px-4 py-3 backdrop-blur lg:sticky lg:bottom-0 lg:mt-5 lg:rounded-xl lg:border lg:shadow-lift">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-auto hidden text-xs text-muted-foreground sm:block">
            Scheduled for <b className="text-foreground">{fmt.date(scheduledDate.toISOString(), 'EEE d MMM, h:mm a')}</b>{d.recurrence !== 'none' && ` · repeats ${d.recurrence}`}
          </span>
          <Tooltip content={draftBlocking[0]?.text ?? (canDraft ? null : permissionHint('publisher.draft'))}>
            <span><Button variant="ghost" size="sm" disabled={disabledAll || busy || draftBlocking.length > 0} loading={saving === 'draft'} onClick={saveDraft}><Save /> Save draft</Button></span>
          </Tooltip>
          <Tooltip content={blocking[0]?.text ?? `Next free best-time slot: ${fmt.date(nextFreeSlot(slots, data.posts, editingPost?.id).toISOString(), 'EEE d MMM, h:mm a')}`}>
            <span><Button variant="outline" size="sm" disabled={disabledAll || busy || blocking.length > 0} loading={saving === 'queue'} onClick={queue}><ListOrdered /> Add to queue</Button></span>
          </Tooltip>
          <Tooltip content={blocking[0]?.text ?? (inPast ? 'Pick a future time' : null)}>
            <span><Button variant="soft" size="sm" disabled={disabledAll || busy || blocking.length > 0 || inPast} loading={saving === 'schedule'} onClick={() => schedule(scheduledDate, 'schedule')}><CalendarClock /> {canApprove ? 'Schedule' : 'Submit for approval'}</Button></span>
          </Tooltip>
          <Tooltip content={blocking[0]?.text ?? (canApprove ? null : `${permissionHint('publisher.approve')} to publish immediately`)}>
            <span><Button size="sm" disabled={!canApprove || busy || blocking.length > 0} loading={saving === 'now'} onClick={postNow}><Send /> Post now</Button></span>
          </Tooltip>
        </div>
      </div>

      <MediaPickerDialog open={pickerOpen} onOpenChange={setPickerOpen} media={data.media} loading={data.mediaLoading} selected={d.mediaIds} onConfirm={(ids) => set('mediaIds', ids)} />
      <CropDialog asset={cropping} onClose={() => setCropping(null)} onCropped={(a) => cropping && set('mediaIds', d.mediaIds.map((id) => (id === cropping.id ? a.id : id)))} />
      <AssetEditDialog asset={editingAsset} onClose={() => setEditingAsset(null)} folders={[...new Set(data.media.map((m) => m.folder))]} />
      <PublishResultsDialog
        postId={resultsFor}
        running={actions.publishing}
        channelById={data.channelById}
        onClose={() => { setResultsFor(null); navigate('/publisher/list') }}
        onViewCalendar={() => { setResultsFor(null); navigate('/publisher') }}
        onRetry={(p) => actions.retry(p, data.targetsByPost.get(p.id) ?? [])}
      />
    </div>
  )
}

function targetRow(postId: string, channelId: string, type: Post['post_type'] extends never ? never : import('@shared/channels.ts').ChannelType, override: string | null, status: 'scheduled' | 'pending') {
  return { post_id: postId, channel_id: channelId, channel_type: type, body_override: override, status, external_id: null, error: null, attempts: 0, published_at: null, metrics: { likes: 0, comments: 0, shares: 0, reach: 0, impressions: 0, clicks: 0 } }
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" role="tab" aria-selected={active} onClick={onClick} className={cn('relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 pb-2.5 pt-1 text-[13px] font-medium transition-colors', active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}>
      {children}
      {active && <motion.span layoutId="composer-tab" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary" />}
    </button>
  )
}

function CharCounters({ selected, textFor, active, postType }: { selected: import('@shared/types.ts').Channel[]; textFor: (id: string) => string; active: string; postType: PostType }) {
  const shown = active === 'all' ? selected : selected.filter((c) => c.id === active)
  if (!shown.length) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {shown.map((c) => {
        const lim = CHANNELS[c.type].charLimit
        const len = textFor(c.id).length
        const st = limitState(len, lim)
        const thread = c.type === 'x' && postType === 'thread'
        return (
          <Tooltip key={c.id} content={lim ? `${CHANNELS[c.type].shortLabel} allows ${fmt.number(lim)} characters${thread ? ' per post — longer text is split into a thread' : ''}` : 'No character limit'}>
            <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-semibold tabular-nums transition',
              st.over && !thread ? 'border-danger/50 bg-danger-soft text-[#a3271e] dark:text-[#ff9b92]' : st.near && !thread ? 'border-warning/50 bg-warning-soft' : 'border-border text-muted-foreground')}>
              <ChannelIcon type={c.type} size={14} rounded="full" />
              {c.type === 'x' ? <XCounter len={thread ? 0 : len} size={16} /> : null}
              {lim ? (st.over && !thread ? `${fmt.number(len - lim)} over` : `${fmt.number(len)}/${fmt.compact(lim)}`) : fmt.number(len)}
            </span>
          </Tooltip>
        )
      })}
    </div>
  )
}

function ComposerSkeleton() {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
      <div className="space-y-4">
        <Card className="space-y-3 p-5"><Skeleton className="h-4 w-24" /><div className="grid gap-2 sm:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14" />)}</div></Card>
        <Card className="space-y-3 p-5"><Skeleton className="h-8 w-2/3" /><Skeleton className="h-40 w-full" /><Skeleton className="h-24 w-24" /></Card>
      </div>
      <Card className="space-y-3 p-5"><Skeleton className="h-6 w-32" /><Skeleton className="h-80 w-full" /></Card>
    </div>
  )
}
