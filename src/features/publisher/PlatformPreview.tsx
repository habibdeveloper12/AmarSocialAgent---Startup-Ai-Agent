// Live previews that mimic each platform's post chrome. Surfaces use theme tokens so they work in dark mode;
// brand accents come from the channel registry.

import { AnimatePresence, motion } from 'framer-motion'
import {
  BarChart2, Bookmark, ChevronLeft, ChevronRight, Globe2, Heart, ImageOff, MessageCircle, MoreHorizontal, Music2, Play, Repeat2, Send,
  Share, Share2, ThumbsUp, Upload,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { CHANNELS, type ChannelType, type PostType } from '@shared/channels.ts'
import type { MediaAsset } from '@shared/types.ts'
import { Avatar } from '@/components/ui/form-controls'
import { cn, fmt } from '@/lib/utils'
import { isVideoUrl } from './lib'

export interface PreviewProps {
  type: ChannelType
  name: string
  handle: string
  avatarUrl?: string | null
  followers?: number
  text: string
  media: MediaAsset[]
  postType: PostType
  firstComment?: string | null
  /** Show simulated engagement numbers (published posts use real metrics) */
  metrics?: { likes: number; comments: number; shares: number; reach?: number } | null
  when?: string | null
}

// ─── Shared bits ──────────────────────────────────────────────────────────
function RichText({ text, linkClass, className }: { text: string; linkClass: string; className?: string }) {
  const parts = text.split(/(#[\p{L}\p{N}_]+|@[\w.]+|https?:\/\/\S+)/gu)
  return (
    <p className={cn('whitespace-pre-wrap break-words', className)}>
      {parts.map((p, i) => (/^(#|@|https?:)/.test(p) ? <span key={i} className={linkClass}>{p}</span> : <span key={i}>{p}</span>))}
    </p>
  )
}

function Clamp({ text, max, linkClass, moreLabel = 'See more', className, prefix }: { text: string; max: number; linkClass: string; moreLabel?: string; className?: string; prefix?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const long = text.length > max
  const shown = open || !long ? text : text.slice(0, max).trimEnd() + '…'
  if (!text.trim()) return <p className={cn('italic text-muted-foreground', className)}>Your caption will appear here.</p>
  return (
    <div className={className}>
      {prefix}
      <RichText text={shown} linkClass={linkClass} className="inline" />
      {long && (
        <button type="button" onClick={() => setOpen((o) => !o)} className="ml-1 font-semibold text-muted-foreground hover:underline">
          {open ? 'See less' : moreLabel}
        </button>
      )}
    </div>
  )
}

function MediaEl({ asset, className, fit = 'cover' }: { asset: MediaAsset; className?: string; fit?: 'cover' | 'contain' }) {
  const video = asset.type === 'video' && isVideoUrl(asset.url)
  return (
    <div className={cn('relative overflow-hidden bg-muted', className)}>
      {video ? (
        <video src={asset.url} muted playsInline className={cn('size-full', fit === 'cover' ? 'object-cover' : 'object-contain')} />
      ) : (
        <img src={asset.url} alt={asset.alt_text || asset.name} className={cn('size-full', fit === 'cover' ? 'object-cover' : 'object-contain')} draggable={false} />
      )}
      {asset.type === 'video' && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-11 items-center justify-center rounded-full bg-dark/55 text-white backdrop-blur-sm">
            <Play className="ml-0.5 size-5" fill="currentColor" />
          </span>
        </span>
      )}
    </div>
  )
}

function NoMedia({ className, label = 'Add media to preview it here' }: { className?: string; label?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-1.5 bg-muted text-xs text-muted-foreground', className)}>
      <ImageOff className="size-5" />
      {label}
    </div>
  )
}

function Carousel({ media, className, dots = 'below' }: { media: MediaAsset[]; className?: string; dots?: 'below' | 'overlay' }) {
  const [i, setI] = useState(0)
  const idx = Math.min(i, media.length - 1)
  return (
    <div className="relative">
      <div className={cn('relative overflow-hidden', className)}>
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div key={media[idx].id} initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -40, opacity: 0 }} transition={{ duration: 0.2 }} className="absolute inset-0">
            <MediaEl asset={media[idx]} className="size-full" />
          </motion.div>
        </AnimatePresence>
        {media.length > 1 && (
          <>
            <span className="absolute right-2 top-2 rounded-full bg-dark/60 px-2 py-0.5 text-[11px] font-semibold text-white">{idx + 1}/{media.length}</span>
            {idx > 0 && (
              <button type="button" aria-label="Previous image" onClick={() => setI(idx - 1)} className="absolute left-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-dark shadow">
                <ChevronLeft className="size-4" />
              </button>
            )}
            {idx < media.length - 1 && (
              <button type="button" aria-label="Next image" onClick={() => setI(idx + 1)} className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-dark shadow">
                <ChevronRight className="size-4" />
              </button>
            )}
          </>
        )}
      </div>
      {media.length > 1 && (
        <div className={cn('flex justify-center gap-1', dots === 'below' ? 'pt-2.5' : 'absolute inset-x-0 bottom-2')}>
          {media.map((m, k) => (
            <span key={m.id} className={cn('size-1.5 rounded-full transition', k === idx ? 'bg-accent' : 'bg-muted-foreground/40')} />
          ))}
        </div>
      )}
    </div>
  )
}

/** Facebook/LinkedIn style grid: 1 full, 2 side by side, 3+ one large + two small with +N. */
function MediaGrid({ media }: { media: MediaAsset[] }) {
  if (!media.length) return null
  if (media.length === 1) {
    const m = media[0]
    const ratio = Math.min(1.25, Math.max(0.56, m.height / m.width))
    return <div style={{ aspectRatio: `${1 / ratio}` }}><MediaEl asset={m} className="size-full" /></div>
  }
  if (media.length === 2) {
    return (
      <div className="grid aspect-[2/1] grid-cols-2 gap-0.5">
        {media.map((m) => <MediaEl key={m.id} asset={m} className="size-full" />)}
      </div>
    )
  }
  return (
    <div className="grid aspect-square grid-cols-2 grid-rows-2 gap-0.5">
      <MediaEl asset={media[0]} className="row-span-2 size-full" />
      <MediaEl asset={media[1]} className="size-full" />
      <div className="relative">
        <MediaEl asset={media[2]} className="size-full" />
        {media.length > 3 && <span className="absolute inset-0 flex items-center justify-center bg-dark/55 text-2xl font-bold text-white">+{media.length - 3}</span>}
      </div>
    </div>
  )
}

function Frame({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-[400px] overflow-hidden rounded-xl border border-border bg-surface text-[13.5px] text-foreground shadow-soft', className)}>{children}</div>
}

function whenLabel(when?: string | null) {
  if (!when) return 'Just now'
  const d = new Date(when)
  return d > new Date() ? fmt.date(when, 'd MMM, h:mm a') : fmt.relative(when)
}

function counts(p: PreviewProps, seed = 1) {
  if (p.metrics) return p.metrics
  const base = Math.max(12, Math.round((p.followers ?? 1800) * 0.012 * seed))
  return { likes: base, comments: Math.round(base * 0.18), shares: Math.round(base * 0.07) }
}

/** Vertical 9:16 canvas used by stories, reels and TikTok. */
function Vertical({ p, children, top, className }: { p: PreviewProps; children?: ReactNode; top?: ReactNode; className?: string }) {
  const m = p.media[0]
  return (
    <div className={cn('relative mx-auto aspect-[9/16] w-full max-w-[300px] overflow-hidden rounded-[22px] bg-dark text-white shadow-lift ring-1 ring-border', className)}>
      {m ? <MediaEl asset={m} className="absolute inset-0 size-full" /> : <NoMedia className="absolute inset-0 bg-dark text-white/70" label="Add a vertical video or image" />}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/60" />
      {top && <div className="absolute inset-x-0 top-0 p-3">{top}</div>}
      {children}
    </div>
  )
}

// ─── Platforms ────────────────────────────────────────────────────────────
function FacebookPreview(p: PreviewProps) {
  const c = counts(p)
  if (p.postType === 'story' || p.postType === 'reel') {
    return (
      <Vertical p={p} top={
        <div>
          {p.postType === 'story' && <div className="mb-2 flex gap-1">{[0, 1].map((i) => <span key={i} className={cn('h-0.5 flex-1 rounded-full', i === 0 ? 'bg-white' : 'bg-white/40')} />)}</div>}
          <div className="flex items-center gap-2 text-[13px] font-semibold">
            <Avatar name={p.name} src={p.avatarUrl} size={30} className="ring-2 ring-[#1877F2]" />
            {p.name}<span className="font-normal text-white/75">{p.postType === 'reel' ? '· Reels' : '· 1m'}</span>
          </div>
        </div>
      }>
        <div className="absolute inset-x-0 bottom-0 p-3 text-[13px]">
          {p.postType === 'reel' && <p className="line-clamp-3 drop-shadow">{p.text || 'Your caption'}</p>}
          <div className="mt-2 flex items-center gap-2 rounded-full border border-white/50 px-3 py-1.5 text-xs text-white/85">{p.postType === 'story' ? 'Reply to story…' : <><ThumbsUp className="size-3.5" /> {fmt.compact(c.likes)} · <MessageCircle className="size-3.5" /> {c.comments}</>}</div>
        </div>
      </Vertical>
    )
  }
  return (
    <Frame>
      <div className="flex items-start gap-2.5 p-3 pb-2">
        <Avatar name={p.name} src={p.avatarUrl} size={40} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold leading-tight">{p.name}</div>
          <div className="flex items-center gap-1 text-xs text-muted-foreground">{whenLabel(p.when)} · <Globe2 className="size-3" /></div>
        </div>
        <MoreHorizontal className="size-5 text-muted-foreground" />
      </div>
      <Clamp text={p.text} max={260} linkClass="text-[#1877F2] dark:text-accent" className="px-3 pb-3 leading-snug" />
      {p.media.length > 0 && <MediaGrid media={p.media} />}
      <div className="flex items-center justify-between px-3 py-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="flex -space-x-1"><span className="flex size-4 items-center justify-center rounded-full bg-[#1877F2] text-white ring-2 ring-surface"><ThumbsUp className="size-2.5" fill="currentColor" /></span><span className="flex size-4 items-center justify-center rounded-full bg-[#F33E58] text-white ring-2 ring-surface"><Heart className="size-2.5" fill="currentColor" /></span></span>
          {fmt.number(c.likes)}
        </span>
        <span>{c.comments} comments · {c.shares} shares</span>
      </div>
      <div className="mx-3 grid grid-cols-3 border-t border-border py-1 text-[13px] font-semibold text-muted-foreground">
        {[[ThumbsUp, 'Like'], [MessageCircle, 'Comment'], [Share2, 'Share']].map(([I, l]) => { const Icon = I as typeof ThumbsUp; return <span key={l as string} className="flex items-center justify-center gap-1.5 rounded-md py-1.5"><Icon className="size-4" />{l as string}</span> })}
      </div>
      {p.firstComment && <FirstComment p={p} tone="facebook" />}
    </Frame>
  )
}

function FirstComment({ p, tone }: { p: PreviewProps; tone: 'facebook' | 'instagram' | 'linkedin' }) {
  return (
    <div className="flex items-start gap-2 border-t border-border px-3 py-2.5">
      <Avatar name={p.name} src={p.avatarUrl} size={26} />
      <div className={cn('min-w-0 flex-1 text-[12.5px]', tone !== 'instagram' && 'rounded-2xl bg-muted px-3 py-1.5')}>
        <span className="mr-1 font-semibold">{tone === 'instagram' ? p.handle.replace(/^@/, '') : p.name}</span>
        <RichText text={p.firstComment!} linkClass="text-[#2b6cb0] dark:text-accent" className="inline" />
        <div className="mt-0.5 text-[10.5px] font-semibold text-muted-foreground">First comment · Pinned</div>
      </div>
    </div>
  )
}

function InstagramPreview(p: PreviewProps) {
  const c = counts(p, 1.4)
  const handle = p.handle.replace(/^@/, '')
  const ring = <span className="rounded-full p-[2px]" style={{ background: 'linear-gradient(135deg,#FEDA75,#FA7E1E,#D62976,#962FBF,#4F5BD5)' }}><span className="block rounded-full bg-surface p-[2px]"><Avatar name={p.name} src={p.avatarUrl} size={30} /></span></span>
  if (p.postType === 'story' || p.postType === 'reel') {
    return (
      <Vertical p={p} top={
        <div>
          {p.postType === 'story' && <div className="mb-2 flex gap-1">{(p.media.length ? p.media : [null]).map((_, i) => <span key={i} className={cn('h-0.5 flex-1 rounded-full', i === 0 ? 'bg-white' : 'bg-white/40')} />)}</div>}
          <div className="flex items-center gap-2 text-[13px] font-semibold">{ring}{handle}<span className="font-normal text-white/75">{p.postType === 'reel' ? '· Follow' : '2m'}</span></div>
        </div>
      }>
        {p.postType === 'reel' && (
          <div className="absolute bottom-16 right-2.5 flex flex-col items-center gap-4 text-[11px] font-semibold">
            <span className="flex flex-col items-center gap-0.5"><Heart className="size-6" />{fmt.compact(c.likes)}</span>
            <span className="flex flex-col items-center gap-0.5"><MessageCircle className="size-6" />{c.comments}</span>
            <Send className="size-6" />
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 p-3 text-[13px]">
          {p.postType === 'reel' ? <p className="line-clamp-2 pr-10 drop-shadow"><b>{handle}</b> {p.text}</p> : <div className="flex items-center gap-2"><span className="flex-1 rounded-full border border-white/60 px-3 py-2 text-xs text-white/85">Send message</span><Heart className="size-6" /><Send className="size-6" /></div>}
        </div>
      </Vertical>
    )
  }
  return (
    <Frame>
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        {ring}
        <div className="min-w-0 flex-1 text-[13px] font-semibold leading-tight">{handle}<div className="text-[11px] font-normal text-muted-foreground">Sponsored · Australia</div></div>
        <MoreHorizontal className="size-5" />
      </div>
      {p.media.length ? <Carousel media={p.media} className="aspect-square" /> : <NoMedia className="aspect-square" label="Instagram posts need at least one image" />}
      <div className="flex items-center gap-3.5 px-3 pb-1 pt-2.5">
        <Heart className="size-6" /><MessageCircle className="size-6" /><Send className="size-6" />
        <Bookmark className="ml-auto size-6" />
      </div>
      <div className="px-3 text-[13px] font-semibold">{fmt.number(c.likes)} likes</div>
      <Clamp text={p.text} max={125} moreLabel="more" linkClass="text-[#00376b] dark:text-accent" className="px-3 pb-1 pt-0.5 leading-snug" prefix={<span className="mr-1 font-semibold">{handle}</span>} />
      <div className="px-3 pb-2 text-xs text-muted-foreground">View all {c.comments} comments · {whenLabel(p.when)}</div>
      {p.firstComment && <FirstComment p={p} tone="instagram" />}
    </Frame>
  )
}

function LinkedInPreview(p: PreviewProps) {
  const c = counts(p, 0.8)
  return (
    <Frame>
      <div className="flex items-start gap-2.5 p-3 pb-2">
        <Avatar name={p.name} src={p.avatarUrl} size={46} className="rounded-md" />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold leading-tight">{p.name}</div>
          <div className="text-xs text-muted-foreground">{fmt.number(p.followers ?? 0)} followers</div>
          <div className="flex items-center gap-1 text-xs text-muted-foreground">{whenLabel(p.when)} · <Globe2 className="size-3" /></div>
        </div>
        <span className="text-sm font-semibold text-[#0A66C2] dark:text-accent">+ Follow</span>
      </div>
      <Clamp text={p.text} max={210} moreLabel="…see more" linkClass="font-semibold text-[#0A66C2] dark:text-accent" className="px-3 pb-3 leading-snug" />
      {p.media.length > 0 && (p.postType === 'carousel' ? <Carousel media={p.media} className="aspect-[4/5]" /> : <MediaGrid media={p.media} />)}
      <div className="flex items-center justify-between px-3 py-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1"><span className="flex size-4 items-center justify-center rounded-full bg-[#0A66C2] text-white"><ThumbsUp className="size-2.5" fill="currentColor" /></span>{fmt.number(c.likes)}</span>
        <span>{c.comments} comments · {c.shares} reposts</span>
      </div>
      <div className="mx-3 grid grid-cols-4 border-t border-border py-1 text-xs font-semibold text-muted-foreground">
        {[[ThumbsUp, 'Like'], [MessageCircle, 'Comment'], [Repeat2, 'Repost'], [Send, 'Send']].map(([I, l]) => { const Icon = I as typeof ThumbsUp; return <span key={l as string} className="flex items-center justify-center gap-1 py-1.5"><Icon className="size-4" />{l as string}</span> })}
      </div>
      {p.firstComment && <FirstComment p={p} tone="linkedin" />}
    </Frame>
  )
}

/** Splits long text into ≤280 character tweets on word boundaries. */
export function splitThread(text: string, limit = 280): string[] {
  const words = text.split(/(\s+)/)
  const out: string[] = []
  let cur = ''
  const reserve = 6 // room for " 1/9"
  for (const w of words) {
    if ((cur + w).length > limit - reserve && cur.trim()) {
      out.push(cur.trim())
      cur = w.trimStart()
    } else cur += w
  }
  if (cur.trim()) out.push(cur.trim())
  return out.length > 1 ? out.map((t, i) => `${t} ${i + 1}/${out.length}`) : out
}

export function XCounter({ len, limit = 280, size = 22 }: { len: number; limit?: number; size?: number }) {
  const r = (size - 4) / 2
  const circ = 2 * Math.PI * r
  const pct = Math.min(1, len / limit)
  const left = limit - len
  const colour = left < 0 ? 'var(--danger)' : left <= 20 ? 'var(--warning)' : 'var(--accent)'
  return (
    <span className="relative inline-flex items-center justify-center" title={`${left} characters left`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={2} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colour} strokeWidth={2} strokeLinecap="round" strokeDasharray={circ} animate={{ strokeDashoffset: circ * (1 - pct) }} transition={{ duration: 0.25 }} />
      </svg>
      {left <= 20 && <span className={cn('absolute text-[9px] font-bold tabular-nums', left < 0 ? 'text-danger' : 'text-muted-foreground')}>{left}</span>}
    </span>
  )
}

function XPreview(p: PreviewProps) {
  const c = counts(p, 0.6)
  const tweets = p.postType === 'thread' ? splitThread(p.text) : [p.text]
  return (
    <Frame>
      {tweets.map((t, i) => (
        <div key={i} className="relative flex gap-2.5 px-3 pt-3">
          {i < tweets.length - 1 && <span className="absolute bottom-0 left-[31px] top-[52px] w-0.5 bg-border" />}
          <Avatar name={p.name} src={p.avatarUrl} size={40} />
          <div className="min-w-0 flex-1 pb-2">
            <div className="flex items-center gap-1 text-[13.5px]">
              <span className="truncate font-bold">{p.name}</span>
              <span className="truncate text-muted-foreground">{p.handle} · {i === 0 ? whenLabel(p.when).replace(' ago', '') : '1m'}</span>
              <MoreHorizontal className="ml-auto size-4 shrink-0 text-muted-foreground" />
            </div>
            {t.trim() ? <RichText text={t} linkClass="text-[#1d9bf0]" className="mt-0.5 leading-snug" /> : <p className="mt-0.5 italic text-muted-foreground">Your post will appear here.</p>}
            {i === 0 && p.media.length > 0 && (
              <div className="mt-2.5 overflow-hidden rounded-2xl border border-border">
                {p.media.length === 1 ? <div className="aspect-[16/10]"><MediaEl asset={p.media[0]} className="size-full" /></div> : (
                  <div className="grid aspect-[16/10] grid-cols-2 gap-0.5">{p.media.slice(0, 4).map((m) => <MediaEl key={m.id} asset={m} className="size-full" />)}</div>
                )}
              </div>
            )}
            <div className="mt-2.5 flex items-center justify-between pr-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1"><MessageCircle className="size-4" />{i === 0 ? c.comments : ''}</span>
              <span className="inline-flex items-center gap-1"><Repeat2 className="size-4" />{i === 0 ? c.shares : ''}</span>
              <span className="inline-flex items-center gap-1"><Heart className="size-4" />{i === 0 ? c.likes : ''}</span>
              <span className="inline-flex items-center gap-1"><BarChart2 className="size-4" />{i === 0 ? fmt.compact(c.likes * 28) : ''}</span>
              <Upload className="size-4" />
            </div>
          </div>
        </div>
      ))}
      <div className="flex items-center justify-between border-t border-border px-3 py-2 text-xs text-muted-foreground">
        <span>{p.postType === 'thread' ? `${tweets.length} post${tweets.length === 1 ? '' : 's'} in thread` : `${p.text.length}/280`}</span>
        <XCounter len={p.postType === 'thread' ? Math.max(...tweets.map((t) => t.length)) : p.text.length} />
      </div>
    </Frame>
  )
}

function TikTokPreview(p: PreviewProps) {
  const c = counts(p, 2)
  const handle = p.handle.replace(/^@/, '')
  return (
    <Vertical p={p} top={<div className="flex justify-center gap-4 text-[13px] font-semibold text-white/70"><span>Following</span><span className="border-b-2 border-white pb-0.5 text-white">For You</span></div>}>
      <div className="absolute bottom-20 right-2 flex flex-col items-center gap-3.5 text-[11px] font-semibold">
        <span className="relative mb-1"><Avatar name={p.name} src={p.avatarUrl} size={38} className="ring-2 ring-white" /><span className="absolute -bottom-1.5 left-1/2 flex size-4 -translate-x-1/2 items-center justify-center rounded-full bg-[#FE2C55] text-[11px] leading-none text-white">+</span></span>
        <span className="flex flex-col items-center"><Heart className="size-7" fill="currentColor" />{fmt.compact(c.likes)}</span>
        <span className="flex flex-col items-center"><MessageCircle className="size-7" fill="currentColor" />{c.comments}</span>
        <span className="flex flex-col items-center"><Bookmark className="size-7" fill="currentColor" />{c.shares}</span>
        <span className="flex flex-col items-center"><Share className="size-7" />Share</span>
      </div>
      <div className="absolute inset-x-0 bottom-0 space-y-1.5 p-3 pr-16 text-[12.5px]">
        <div className="font-bold">@{handle}</div>
        <p className="line-clamp-3 leading-snug drop-shadow">{p.text || 'Your caption'}</p>
        <div className="flex items-center gap-1.5 text-xs"><Music2 className="size-3.5" /><span className="truncate">original sound — {p.name}</span></div>
      </div>
    </Vertical>
  )
}

function YouTubePreview(p: PreviewProps) {
  const [title, ...rest] = (p.text || '').split('\n')
  const desc = rest.join('\n').trim() || p.text
  if (p.postType === 'reel') {
    return (
      <Vertical p={p} top={<div className="flex items-center gap-1.5 text-sm font-bold"><span className="flex size-5 items-center justify-center rounded-md bg-[#FF0000]"><Play className="size-3" fill="white" /></span>Shorts</div>}>
        <div className="absolute bottom-20 right-2.5 flex flex-col items-center gap-4 text-[11px] font-semibold">
          <span className="flex flex-col items-center"><ThumbsUp className="size-6" />{fmt.compact(counts(p, 2).likes)}</span>
          <span className="flex flex-col items-center"><MessageCircle className="size-6" />{counts(p).comments}</span>
          <span className="flex flex-col items-center"><Share className="size-6" />Share</span>
        </div>
        <div className="absolute inset-x-0 bottom-0 space-y-1.5 p-3 pr-14 text-[12.5px]">
          <div className="flex items-center gap-2 font-semibold"><Avatar name={p.name} src={p.avatarUrl} size={26} />{p.handle}<span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-dark">Subscribe</span></div>
          <p className="line-clamp-2">{title || 'Your Short title'}</p>
        </div>
      </Vertical>
    )
  }
  const m = p.media[0]
  return (
    <Frame>
      <div className="relative aspect-video">
        {m ? <MediaEl asset={m} className="size-full" /> : <NoMedia className="size-full" label="YouTube needs a video" />}
        {m && <span className="absolute bottom-2 right-2 rounded bg-dark/80 px-1.5 py-0.5 text-[11px] font-semibold text-white">{m.duration ? fmt.duration(m.duration).replace('m ', ':').replace('s', '') : '0:30'}</span>}
      </div>
      <div className="flex gap-3 p-3">
        <Avatar name={p.name} src={p.avatarUrl} size={36} />
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-[14px] font-semibold leading-snug">{title || 'Your video title'}</div>
          <div className="mt-0.5 text-xs text-muted-foreground">{p.name} · {p.metrics?.reach ? `${fmt.compact(p.metrics.reach)} views` : '0 views'} · {whenLabel(p.when)}</div>
        </div>
        <MoreHorizontal className="size-5 shrink-0 text-muted-foreground" />
      </div>
      <div className="mx-3 mb-3 rounded-xl bg-muted p-2.5 text-xs">
        <Clamp text={desc} max={140} moreLabel="…more" linkClass="text-[#065fd4] dark:text-accent" />
      </div>
    </Frame>
  )
}

function GoogleBusinessPreview(p: PreviewProps) {
  return (
    <Frame>
      <div className="flex items-center gap-2.5 p-3">
        <Avatar name={p.name} src={p.avatarUrl} size={40} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold leading-tight">{p.name}</div>
          <div className="text-xs text-muted-foreground">Posted {whenLabel(p.when).toLowerCase()} · Update</div>
        </div>
        <MoreHorizontal className="size-5 text-muted-foreground" />
      </div>
      {p.media[0] && <div className="aspect-[4/3]"><MediaEl asset={p.media[0]} className="size-full" /></div>}
      <Clamp text={p.text} max={220} moreLabel="More" linkClass="text-[#1a73e8] dark:text-accent" className="p-3 leading-snug" />
      <div className="flex items-center gap-2 px-3 pb-3">
        <span className="rounded-full border border-border px-4 py-1.5 text-[13px] font-medium text-[#1a73e8] dark:text-accent">Learn more</span>
        <Share2 className="ml-auto size-4 text-muted-foreground" />
      </div>
    </Frame>
  )
}

function PinterestPreview(p: PreviewProps) {
  const [title, ...rest] = (p.text || '').split('\n')
  const m = p.media[0]
  const ratio = m ? Math.min(1.8, Math.max(1, m.height / m.width)) : 1.5
  return (
    <div className="mx-auto w-full max-w-[280px] text-foreground">
      <div className="group relative overflow-hidden rounded-[22px] shadow-soft" style={{ aspectRatio: `${1 / ratio}` }}>
        {m ? <MediaEl asset={m} className="size-full" /> : <NoMedia className="size-full" label="Pins need an image" />}
        <span className="absolute right-3 top-3 rounded-full bg-[#E60023] px-4 py-2.5 text-sm font-bold text-white shadow">Save</span>
        <span className="absolute bottom-3 right-3 flex size-8 items-center justify-center rounded-full bg-white/90 text-dark"><Upload className="size-4" /></span>
      </div>
      <div className="px-1 pt-2">
        <div className="line-clamp-2 text-[14px] font-semibold leading-snug">{title?.slice(0, 100) || 'Your pin title'}</div>
        {rest.join(' ').trim() && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{rest.join(' ')}</p>}
        <div className="mt-2 flex items-center gap-2 text-xs font-medium"><Avatar name={p.name} src={p.avatarUrl} size={24} />{p.name}</div>
      </div>
    </div>
  )
}

function GenericPreview(p: PreviewProps) {
  const def = CHANNELS[p.type]
  return (
    <Frame>
      <div className="flex items-center gap-2.5 border-b border-border p-3" style={{ borderTop: `3px solid ${def.colour}` }}>
        <Avatar name={p.name} src={p.avatarUrl} size={36} />
        <div className="min-w-0 flex-1"><div className="truncate font-semibold">{p.name}</div><div className="text-xs text-muted-foreground">{def.label}</div></div>
      </div>
      {p.media[0] && <div className="aspect-video"><MediaEl asset={p.media[0]} className="size-full" /></div>}
      <Clamp text={p.text} max={400} linkClass="text-[#2b6cb0] dark:text-accent" className="p-3 leading-snug" />
    </Frame>
  )
}

export function PlatformPreview(p: PreviewProps) {
  switch (p.type) {
    case 'facebook': return <FacebookPreview {...p} />
    case 'instagram': return <InstagramPreview {...p} />
    case 'linkedin': return <LinkedInPreview {...p} />
    case 'x': return <XPreview {...p} />
    case 'tiktok': return <TikTokPreview {...p} />
    case 'youtube': return <YouTubePreview {...p} />
    case 'google_business': return <GoogleBusinessPreview {...p} />
    case 'pinterest': return <PinterestPreview {...p} />
    default: return <GenericPreview {...p} />
  }
}
