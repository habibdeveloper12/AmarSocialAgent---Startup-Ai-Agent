// Publisher helpers: data bundle hook, status metadata, post type rules, best-time maths, image utils.

import { addDays, format, set as setDate, startOfHour } from 'date-fns'
import { useMemo } from 'react'
import { CHANNELS, channelSupports, type PostType } from '@shared/channels.ts'
import type { Channel, MediaAsset, Post, PostStatus, PostTarget } from '@shared/types.ts'
import { useList } from '@/data/hooks'

// ─── Data ─────────────────────────────────────────────────────────────────
export function usePublisherData() {
  const posts = useList('posts', { order: [{ column: 'scheduled_at', ascending: true }] })
  const targets = useList('post_targets')
  const channels = useList('channels', { order: [{ column: 'created_at', ascending: true }] })
  const media = useList('media_assets', { order: [{ column: 'created_at', ascending: false }] })

  const targetsByPost = useMemo(() => {
    const m = new Map<string, PostTarget[]>()
    for (const t of targets.data ?? []) {
      const arr = m.get(t.post_id) ?? []
      arr.push(t)
      m.set(t.post_id, arr)
    }
    return m
  }, [targets.data])
  const channelById = useMemo(() => new Map((channels.data ?? []).map((c) => [c.id, c])), [channels.data])
  const mediaById = useMemo(() => new Map((media.data ?? []).map((m) => [m.id, m])), [media.data])

  return {
    posts: posts.data ?? [],
    targets: targets.data ?? [],
    channels: channels.data ?? [],
    media: media.data ?? [],
    targetsByPost,
    channelById,
    mediaById,
    isLoading: posts.isLoading || targets.isLoading || channels.isLoading,
    mediaLoading: media.isLoading,
    error: posts.error ?? targets.error ?? channels.error,
    refetch: () => {
      posts.refetch()
      targets.refetch()
      channels.refetch()
    },
  }
}
export type PublisherData = ReturnType<typeof usePublisherData>

/** Channels that can publish (capability) — includes unhealthy ones so they can be shown disabled. */
export function publishableChannels(channels: Channel[]) {
  return channels.filter((c) => channelSupports(c.type, 'can_post'))
}
export function channelUsable(c: Channel) {
  return channelSupports(c.type, 'can_post') && (c.status === 'connected' || c.status === 'expiring')
}
export function channelProblem(c: Channel): string | null {
  if (!channelSupports(c.type, 'can_post')) return null
  if (c.status === 'error') return c.error_message ?? `${c.name} needs to be reconnected.`
  if (c.status === 'disconnected') return `${c.name} is disconnected. Reconnect it in Channels.`
  return null
}

// ─── Status ───────────────────────────────────────────────────────────────
export const STATUS_ORDER: PostStatus[] = ['draft', 'pending_approval', 'approved', 'scheduled', 'published', 'failed']
export const STATUS_LABEL: Record<PostStatus, string> = {
  draft: 'Draft',
  pending_approval: 'Pending approval',
  approved: 'Approved',
  scheduled: 'Scheduled',
  published: 'Published',
  failed: 'Failed',
}
/** Token-based dot classes for compact status indicators (always paired with text or an icon). */
export const STATUS_DOT: Record<PostStatus, string> = {
  draft: 'bg-muted-foreground/60',
  pending_approval: 'bg-warning',
  approved: 'bg-accent',
  scheduled: 'bg-primary',
  published: 'bg-success',
  failed: 'bg-danger',
}
export function isStatus(s: string | null): s is PostStatus {
  return !!s && (STATUS_ORDER as string[]).includes(s)
}
export const EDITABLE: PostStatus[] = ['draft', 'pending_approval', 'approved', 'scheduled', 'failed']
export const RESCHEDULABLE: PostStatus[] = ['draft', 'pending_approval', 'approved', 'scheduled']

// ─── Post types ───────────────────────────────────────────────────────────
export const POST_TYPES: { value: PostType; label: string; hint: string }[] = [
  { value: 'feed', label: 'Feed post', hint: 'Text with optional images' },
  { value: 'reel', label: 'Reel / Short', hint: 'Vertical video up to 90s' },
  { value: 'story', label: 'Story', hint: 'Disappears after 24 hours' },
  { value: 'carousel', label: 'Carousel', hint: '2–10 swipeable images' },
  { value: 'thread', label: 'Thread', hint: 'A chain of connected posts' },
  { value: 'video', label: 'Video', hint: 'Landscape or square video' },
]
export const POST_TYPE_LABEL = Object.fromEntries(POST_TYPES.map((t) => [t.value, t.label])) as Record<PostType, string>

export function postTypeSupport(types: Channel['type'][], pt: PostType) {
  const unsupported = types.filter((t) => !CHANNELS[t].postTypes.includes(pt))
  return { ok: unsupported.length === 0, unsupported }
}

// ─── Body / limits ────────────────────────────────────────────────────────
export function bodyFor(post: Pick<Post, 'body'>, target?: Pick<PostTarget, 'body_override'> | null) {
  return target?.body_override ?? post.body
}
export function limitState(len: number, limit: number | null) {
  if (!limit) return { over: false, near: false, left: null as number | null }
  return { over: len > limit, near: len > limit * 0.9, left: limit - len }
}

// ─── Best time ────────────────────────────────────────────────────────────
export interface Slot {
  weekday: number // 0 = Sunday
  hour: number
  score: number
  samples: number
}
const DEFAULT_SLOTS: Slot[] = [
  { weekday: 2, hour: 9, score: 0, samples: 0 },
  { weekday: 4, hour: 12, score: 0, samples: 0 },
  { weekday: 6, hour: 18, score: 0, samples: 0 },
]

/** Ranks weekday/hour slots by average engagement rate of published targets (optionally for given channels). */
export function bestTimeSlots(targets: PostTarget[], channelIds?: string[], top = 3): Slot[] {
  const pool = targets.filter((t) => t.status === 'published' && t.published_at && t.metrics.reach > 0 && (!channelIds?.length || channelIds.includes(t.channel_id)))
  const src = pool.length >= 3 ? pool : targets.filter((t) => t.status === 'published' && t.published_at && t.metrics.reach > 0)
  const buckets = new Map<string, { weekday: number; hour: number; total: number; n: number }>()
  for (const t of src) {
    const d = new Date(t.published_at!)
    const key = `${d.getDay()}-${d.getHours()}`
    const eng = (t.metrics.likes + t.metrics.comments * 2 + t.metrics.shares * 3 + t.metrics.clicks) / t.metrics.reach
    const b = buckets.get(key) ?? { weekday: d.getDay(), hour: d.getHours(), total: 0, n: 0 }
    b.total += eng
    b.n++
    buckets.set(key, b)
  }
  const ranked = [...buckets.values()]
    .map((b) => ({ weekday: b.weekday, hour: b.hour, score: b.total / b.n, samples: b.n }))
    .sort((a, b) => b.score - a.score)
    .slice(0, top)
  return ranked.length ? ranked : DEFAULT_SLOTS.slice(0, top)
}

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export function slotLabel(s: Pick<Slot, 'weekday' | 'hour'>) {
  const h = s.hour % 12 === 0 ? 12 : s.hour % 12
  return `${WEEKDAYS[s.weekday]} ${h} ${s.hour < 12 ? 'am' : 'pm'}`
}

/** Next future occurrence of a weekday/hour slot, `weeksAhead` weeks further out. */
export function nextOccurrence(s: Pick<Slot, 'weekday' | 'hour'>, from = new Date(), weeksAhead = 0): Date {
  let d = setDate(from, { hours: s.hour, minutes: 0, seconds: 0, milliseconds: 0 })
  const diff = (s.weekday - d.getDay() + 7) % 7
  d = addDays(d, diff)
  if (d <= from) d = addDays(d, 7)
  return addDays(d, weeksAhead * 7)
}

/** First best-time slot (over the next 6 weeks) with no other post scheduled in the same hour. */
export function nextFreeSlot(slots: Slot[], posts: Post[], excludeId?: string): Date {
  const taken = new Set(
    posts
      .filter((p) => p.id !== excludeId && p.scheduled_at && p.status !== 'draft')
      .map((p) => startOfHour(new Date(p.scheduled_at!)).getTime()),
  )
  const candidates: Date[] = []
  for (let w = 0; w < 6; w++) for (const s of slots) candidates.push(nextOccurrence(s, new Date(), w))
  candidates.sort((a, b) => a.getTime() - b.getTime())
  return candidates.find((c) => !taken.has(c.getTime())) ?? candidates[candidates.length - 1]
}

// ─── Dates ────────────────────────────────────────────────────────────────
export const dayKey = (d: Date | string) => format(typeof d === 'string' ? new Date(d) : d, 'yyyy-MM-dd')
export function combineDateTime(date: string, time: string) {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  return new Date(y, m - 1, d, hh, mm, 0, 0)
}
/** Moves an ISO date to another day (yyyy-MM-dd) keeping its local time of day. */
export function moveToDay(iso: string | null, key: string) {
  const [y, m, d] = key.split('-').map(Number)
  const base = iso ? new Date(iso) : setDate(new Date(), { hours: 9, minutes: 0 })
  return new Date(y, m - 1, d, base.getHours(), base.getMinutes(), 0, 0).toISOString()
}

// ─── Media ────────────────────────────────────────────────────────────────
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error ?? new Error('Could not read file'))
    r.readAsDataURL(file)
  })
}
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not load image'))
    img.src = src
  })
}
/** Downscales an image data URL so its longest side is ≤ max px. Returns a JPEG/PNG data URL. */
export async function downscale(dataUrl: string, max = 1280, mime = 'image/jpeg') {
  const img = await loadImage(dataUrl)
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.max(1, Math.round(img.naturalWidth * scale))
  const h = Math.max(1, Math.round(img.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
  }
  ctx.drawImage(img, 0, 0, w, h)
  const url = canvas.toDataURL(mime, 0.86)
  return { url, width: w, height: h, size: Math.round((url.length - url.indexOf(',') - 1) * 0.75) }
}
export async function cropImage(src: string, area: { x: number; y: number; width: number; height: number }, max = 1280) {
  const img = await loadImage(src)
  const scale = Math.min(1, max / Math.max(area.width, area.height))
  const w = Math.max(1, Math.round(area.width * scale))
  const h = Math.max(1, Math.round(area.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, w, h)
  const url = canvas.toDataURL('image/jpeg', 0.88)
  return { url, width: w, height: h, size: Math.round((url.length - url.indexOf(',') - 1) * 0.75) }
}

/** Uploads files: images are downscaled to ≤1280px; small videos are stored as-is. */
/** Uploads a file and returns its public URL (backend.uploadFile bound to the workspace). */
export type Uploader = (file: Blob, name: string) => Promise<string>

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  return (await fetch(dataUrl)).blob()
}

export async function filesToAssets(files: File[], folder: string, upload: Uploader): Promise<Partial<MediaAsset>[]> {
  const out: Partial<MediaAsset>[] = []
  for (const file of files) {
    if (file.type.startsWith('image/')) {
      const raw = await readFileAsDataUrl(file)
      const keepPng = file.type === 'image/png' || file.type === 'image/gif' || file.type === 'image/svg+xml'
      const d = await downscale(raw, 1280, keepPng ? 'image/png' : 'image/jpeg')
      const name = keepPng ? file.name : file.name.replace(/\.[a-z0-9]+$/i, '') + '.jpg'
      const url = await upload(await dataUrlToBlob(d.url), name)
      out.push({ type: 'image', url, thumbnail_url: null, name: file.name, width: d.width, height: d.height, size: d.size, alt_text: '', duration: null, folder })
    } else if (file.type.startsWith('video/')) {
      if (file.size > 25e6) throw new Error(`${file.name} is larger than 25 MB. Trim or compress it first.`)
      const local = URL.createObjectURL(file)
      const meta = await new Promise<{ w: number; h: number; d: number }>((resolve) => {
        const v = document.createElement('video')
        v.preload = 'metadata'
        v.onloadedmetadata = () => resolve({ w: v.videoWidth || 1080, h: v.videoHeight || 1920, d: Math.round(v.duration || 0) })
        v.onerror = () => resolve({ w: 1080, h: 1920, d: 0 })
        v.src = local
      })
      URL.revokeObjectURL(local)
      const url = await upload(file, file.name)
      out.push({ type: 'video', url, thumbnail_url: null, name: file.name, width: meta.w, height: meta.h, size: file.size, alt_text: '', duration: meta.d, folder })
    } else {
      throw new Error(`${file.name} isn’t an image or video`)
    }
  }
  return out
}

export function isVideoUrl(url: string) {
  return url.startsWith('data:video') || /\.(mp4|mov|webm)(\?|$)/i.test(url)
}
