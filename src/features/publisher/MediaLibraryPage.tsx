// Media library: grid with type/folder filters, search, upload, alt text editing, delete and usage counts.

import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Crop, Folder, FolderOpen, Images, MoreHorizontal, Pencil, Search, Send, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { MediaAsset } from '@shared/types.ts'
import { CardGridSkeleton, EmptyState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/form-controls'
import { Dialog, DialogContent, DialogFooter, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Tooltip } from '@/components/ui/overlays'
import { Badge, Card, Input } from '@/components/ui/primitives'
import { useRemove, useUpdate } from '@/data/hooks'
import { permissionHint } from '@/lib/permissions'
import { cn, fmt, sum } from '@/lib/utils'
import { useWorkspace } from '@/app/session'
import type { PublisherData } from './lib'
import { AssetEditDialog, AssetThumb, CropDialog, DropZone, UploadButton } from './media'

export function MediaLibraryPage({ data }: { data: PublisherData }) {
  const navigate = useNavigate()
  const { can } = useWorkspace()
  const canEdit = can('publisher.draft')
  const [type, setType] = useState<'all' | 'image' | 'video'>('all')
  const [folder, setFolder] = useState<string>('all')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<MediaAsset | null>(null)
  const [cropping, setCropping] = useState<MediaAsset | null>(null)
  const [deleting, setDeleting] = useState<MediaAsset | null>(null)
  const [missingAlt, setMissingAlt] = useState(false)
  const remove = useRemove('media_assets', { success: 'Deleted from your library' })
  const updatePost = useUpdate('posts')
  const deleteAsset = async (asset: MediaAsset) => {
    // Detach from posts first so no post points at a missing file.
    for (const p of data.posts.filter((x) => x.media_ids.includes(asset.id))) {
      await updatePost.mutateAsync({ id: p.id, patch: { media_ids: p.media_ids.filter((id) => id !== asset.id) } }).catch(() => undefined)
    }
    remove.mutate(asset.id, { onSuccess: () => setDeleting(null) })
  }

  const usage = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of data.posts) for (const id of p.media_ids) m.set(id, (m.get(id) ?? 0) + 1)
    return m
  }, [data.posts])
  const folders = useMemo(() => [...new Set(data.media.map((m) => m.folder))].sort(), [data.media])
  const shown = data.media.filter((m) =>
    (type === 'all' || m.type === type) && (folder === 'all' || m.folder === folder) && (!missingAlt || !m.alt_text) && (!q || `${m.name} ${m.alt_text}`.toLowerCase().includes(q.toLowerCase())),
  )
  const noAlt = data.media.filter((m) => m.type === 'image' && !m.alt_text).length

  return (
    <DropZone folder={folder === 'all' ? 'Uploads' : folder} disabled={!canEdit} className="grid gap-5 lg:grid-cols-[220px_1fr]">
      {/* Folders */}
      <Card className="h-fit p-2">
        <div className="px-2 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Folders</div>
        <div className="flex gap-1 overflow-x-auto lg:flex-col">
          {[{ key: 'all', label: 'All media', count: data.media.length }, ...folders.map((f) => ({ key: f, label: f, count: data.media.filter((m) => m.folder === f).length }))].map((f) => {
            const active = folder === f.key
            const Icon = active ? FolderOpen : f.key === 'all' ? Images : Folder
            return (
              <button key={f.key} onClick={() => setFolder(f.key)} className={cn('relative flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition', active ? 'font-semibold' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
                {active && <motion.span layoutId="media-folder" className="absolute inset-0 rounded-lg bg-primary-soft" transition={{ type: 'spring', bounce: 0.15, duration: 0.35 }} />}
                <Icon className="relative size-4" />
                <span className="relative flex-1 truncate">{f.label}</span>
                <span className="relative text-xs tabular-nums text-muted-foreground">{f.count}</span>
              </button>
            )
          })}
        </div>
        <div className="mt-2 hidden border-t border-border px-2 pt-2 text-xs text-muted-foreground lg:block">
          {data.media.length} files · {fmt.bytes(sum(data.media, (m) => m.size))}
        </div>
      </Card>

      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or alt text…" className="pl-9" aria-label="Search media" />
          </div>
          <Segmented size="sm" value={type} onChange={setType} options={[{ value: 'all', label: 'All' }, { value: 'image', label: 'Images' }, { value: 'video', label: 'Videos' }]} />
          {noAlt > 0 && (
            <button onClick={() => setMissingAlt((v) => !v)} aria-pressed={missingAlt} className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition', missingAlt ? 'border-warning bg-warning-soft' : 'border-border text-muted-foreground hover:text-foreground')}>
              <AlertTriangle className="size-3.5" /> {noAlt} missing alt text
            </button>
          )}
          <div className="ml-auto">
            <Tooltip content={canEdit ? 'Images are resized to 1280px and stored in your library' : permissionHint('publisher.draft')}>
              <span><UploadButton variant="default" size="sm" disabled={!canEdit} folder={folder === 'all' ? 'Uploads' : folder} /></span>
            </Tooltip>
          </div>
        </div>

        {data.mediaLoading ? (
          <CardGridSkeleton count={8} className="sm:grid-cols-3 xl:grid-cols-4" />
        ) : shown.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            <AnimatePresence initial={false}>
              {shown.map((m, i) => {
                const used = usage.get(m.id) ?? 0
                return (
                  <motion.div key={m.id} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1, transition: { delay: Math.min(i, 12) * 0.02 } }} exit={{ opacity: 0, scale: 0.9 }}>
                    <Card className="group overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lift">
                      <button className="block w-full" onClick={() => setEditing(m)} aria-label={`Edit ${m.name}`}>
                        <AssetThumb asset={m} className="aspect-square w-full" />
                      </button>
                      <div className="flex items-start gap-2 p-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-medium" title={m.name}>{m.name}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                            <span>{m.width}×{m.height}</span>·<span>{fmt.bytes(m.size)}</span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            <Badge variant={used ? 'info' : 'muted'}>{used ? `Used in ${used} post${used === 1 ? '' : 's'}` : 'Unused'}</Badge>
                            {m.type === 'image' && !m.alt_text && <Badge variant="warning">No alt text</Badge>}
                          </div>
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${m.name}`}><MoreHorizontal /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent>
                            <DropdownMenuItem disabled={!canEdit} onSelect={() => setEditing(m)}><Pencil /> Edit details & alt text</DropdownMenuItem>
                            {m.type === 'image' && <DropdownMenuItem disabled={!canEdit} onSelect={() => setCropping(m)}><Crop /> Crop a copy</DropdownMenuItem>}
                            <DropdownMenuItem disabled={!canEdit} onSelect={() => navigate(`/publisher/compose?media=${m.id}`)}><Send /> Use in a new post</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem destructive disabled={!canEdit} onSelect={() => setDeleting(m)}><Trash2 /> Delete</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </Card>
                  </motion.div>
                )
              })}
            </AnimatePresence>
          </div>
        ) : (
          <Card>
            <EmptyState
              icon={Images}
              title={data.media.length ? 'No media matches' : 'Your library is empty'}
              description={data.media.length ? 'Try a different folder, type or search.' : 'Upload images and videos once and reuse them across every channel. You can also drop files onto this page.'}
              action={<UploadButton variant="default" size="default" disabled={!canEdit} folder={folder === 'all' ? 'Uploads' : folder} label="Upload media" />}
            />
          </Card>
        )}
        <p className="text-xs text-muted-foreground">Tip: drag files from your computer anywhere onto this page to upload them{folder !== 'all' ? ` into “${folder}”` : ''}.</p>
      </div>

      <AssetEditDialog asset={editing} onClose={() => setEditing(null)} folders={folders} />
      <CropDialog asset={cropping} onClose={() => setCropping(null)} onCropped={() => undefined} />
      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent size="sm" title={`Delete ${deleting?.name ?? 'file'}?`} description={deleting && usage.get(deleting.id) ? `This file is used in ${usage.get(deleting.id)} post(s). Those posts will lose this media.` : 'This permanently removes the file from your library.'}>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="destructive" loading={remove.isPending || updatePost.isPending} onClick={() => deleting && deleteAsset(deleting)}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DropZone>
  )
}
