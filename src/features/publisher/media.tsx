// Media building blocks: upload hook, library picker, crop dialog, asset editor, sortable strip.

import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, horizontalListSortingStrategy, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { motion } from 'framer-motion'
import { Check, Crop as CropIcon, Film, GripVertical, ImagePlus, Images, Loader2, Search, Type, Upload, X } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import Cropper, { type Area } from 'react-easy-crop'
import { toast } from 'sonner'
import type { MediaAsset } from '@shared/types.ts'
import { EmptyState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Segmented, Slider } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter, Tooltip } from '@/components/ui/overlays'
import { Badge, Field, Input, Skeleton, Textarea } from '@/components/ui/primitives'
import { useInsert, useUpdate } from '@/data/hooks'
import { cn, fmt } from '@/lib/utils'
import { useWorkspace } from '@/app/session'
import { cropImage, dataUrlToBlob, filesToAssets } from './lib'

// ─── Upload ───────────────────────────────────────────────────────────────
export function useMediaUpload() {
  const insert = useInsert('media_assets')
  const { backend, workspaceId } = useWorkspace()
  const [uploading, setUploading] = useState(false)
  const upload = useCallback(async (files: FileList | File[] | null, folder = 'Uploads'): Promise<MediaAsset[]> => {
    if (!files || !files.length) return []
    setUploading(true)
    try {
      const rows = await filesToAssets([...files], folder, (blob, name) => backend.uploadFile(workspaceId, blob, name))
      const created = await insert.mutateAsync(rows)
      toast.success(created.length === 1 ? `Uploaded ${created[0].name}` : `Uploaded ${created.length} files`)
      return created
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Upload failed')
      return []
    } finally {
      setUploading(false)
    }
  }, [insert, backend, workspaceId])
  return { upload, uploading }
}

export function UploadButton({ onUploaded, folder, variant = 'outline', size = 'sm', label = 'Upload', disabled }: { onUploaded?: (a: MediaAsset[]) => void; folder?: string; variant?: 'outline' | 'default' | 'soft'; size?: 'sm' | 'default'; label?: string; disabled?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  const { upload, uploading } = useMediaUpload()
  return (
    <>
      <input ref={ref} type="file" accept="image/*,video/*" multiple hidden onChange={async (e) => { const a = await upload(e.target.files, folder); e.target.value = ''; if (a.length) onUploaded?.(a) }} />
      <Button type="button" variant={variant} size={size} loading={uploading} disabled={disabled} onClick={() => ref.current?.click()}><Upload /> {label}</Button>
    </>
  )
}

/** Large drop zone that accepts files dragged from the desktop. */
export function DropZone({ onUploaded, folder, className, children, disabled }: { onUploaded?: (a: MediaAsset[]) => void; folder?: string; className?: string; children?: React.ReactNode; disabled?: boolean }) {
  const [over, setOver] = useState(false)
  const { upload, uploading } = useMediaUpload()
  return (
    <div
      className={cn('relative', className)}
      onDragOver={(e) => { if (disabled || !e.dataTransfer.types.includes('Files')) return; e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={async (e) => {
        if (disabled || !e.dataTransfer.files.length) return
        e.preventDefault()
        setOver(false)
        const a = await upload(e.dataTransfer.files, folder)
        if (a.length) onUploaded?.(a)
      }}
    >
      {children}
      {(over || uploading) && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-primary-soft/80 text-sm font-semibold backdrop-blur-sm">
          {uploading ? <><Loader2 className="mr-2 size-4 animate-spin" /> Uploading…</> : <><Upload className="mr-2 size-4" /> Drop to upload</>}
        </div>
      )}
    </div>
  )
}

// ─── Thumbnail ────────────────────────────────────────────────────────────
export function AssetThumb({ asset, className }: { asset: MediaAsset; className?: string }) {
  return (
    <div className={cn('relative overflow-hidden bg-muted', className)}>
      {asset.url.startsWith('data:video') ? <video src={asset.url} muted className="size-full object-cover" /> : <img src={asset.url} alt={asset.alt_text || asset.name} className="size-full object-cover" draggable={false} loading="lazy" />}
      {asset.type === 'video' && (
        <span className="absolute bottom-1 left-1 inline-flex items-center gap-0.5 rounded bg-dark/70 px-1 py-px text-[10px] font-semibold text-white"><Film className="size-2.5" />{asset.duration ? fmt.duration(asset.duration) : 'Video'}</span>
      )}
    </div>
  )
}

// ─── Library picker ───────────────────────────────────────────────────────
export function MediaPickerDialog({ open, onOpenChange, media, loading, selected, onConfirm, max = 10 }: {
  open: boolean
  onOpenChange: (o: boolean) => void
  media: MediaAsset[]
  loading?: boolean
  selected: string[]
  onConfirm: (ids: string[]) => void
  max?: number
}) {
  const [picked, setPicked] = useState<string[]>(selected)
  const [q, setQ] = useState('')
  const [type, setType] = useState<'all' | 'image' | 'video'>('all')
  const [folder, setFolder] = useState<string>('all')
  const folders = [...new Set(media.map((m) => m.folder))].sort()
  const shown = media.filter((m) => (type === 'all' || m.type === type) && (folder === 'all' || m.folder === folder) && (!q || m.name.toLowerCase().includes(q.toLowerCase())))
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= max ? p : [...p, id]))

  return (
    <Dialog open={open} onOpenChange={(o) => { if (o) setPicked(selected); onOpenChange(o) }}>
      <DialogContent title="Media library" description="Pick images or videos. Selection order is the order they’ll appear in." size="xl">
        <DropZone onUploaded={(a) => setPicked((p) => [...p, ...a.map((x) => x.id)].slice(0, max))}>
          <DialogBody className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-0 flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search files…" className="pl-9" aria-label="Search media" />
              </div>
              <Segmented size="sm" value={type} onChange={setType} options={[{ value: 'all', label: 'All' }, { value: 'image', label: 'Images' }, { value: 'video', label: 'Videos' }]} />
              <UploadButton onUploaded={(a) => setPicked((p) => [...p, ...a.map((x) => x.id)].slice(0, max))} />
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {['all', ...folders].map((f) => (
                <button key={f} onClick={() => setFolder(f)} className={cn('shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition', folder === f ? 'border-primary bg-primary-soft' : 'border-border text-muted-foreground hover:text-foreground')}>{f === 'all' ? 'All folders' : f}</button>
              ))}
            </div>
            {loading ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">{Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="aspect-square" />)}</div>
            ) : shown.length ? (
              <div className="grid max-h-[50vh] grid-cols-3 gap-2 overflow-y-auto p-0.5 sm:grid-cols-5">
                {shown.map((m) => {
                  const idx = picked.indexOf(m.id)
                  return (
                    <button key={m.id} onClick={() => toggle(m.id)} aria-pressed={idx >= 0} className={cn('group relative aspect-square overflow-hidden rounded-xl ring-offset-2 ring-offset-surface transition focus-visible:outline-2 focus-visible:outline-ring', idx >= 0 ? 'ring-2 ring-primary' : 'hover:opacity-90')}>
                      <AssetThumb asset={m} className="size-full" />
                      <span className={cn('absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full border-2 text-[11px] font-bold transition', idx >= 0 ? 'border-primary bg-primary text-dark' : 'border-white/80 bg-dark/20')}>{idx >= 0 ? idx + 1 : ''}</span>
                      <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/60 to-transparent px-1.5 pb-1 pt-4 text-left text-[10.5px] text-white opacity-0 transition group-hover:opacity-100">{m.name}</span>
                    </button>
                  )
                })}
              </div>
            ) : (
              <EmptyState compact icon={Images} title="No media found" description="Upload images or videos, or drop files anywhere in this window." />
            )}
          </DialogBody>
        </DropZone>
        <DialogFooter>
          <span className="mr-auto text-xs text-muted-foreground">{picked.length} selected{max < 99 ? ` · up to ${max}` : ''}</span>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => { onConfirm(picked); onOpenChange(false) }}><Check /> Use {picked.length || ''} {picked.length === 1 ? 'file' : 'files'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─── Crop ─────────────────────────────────────────────────────────────────
const ASPECTS = [
  { value: '1', label: '1:1', ratio: 1 },
  { value: '0.8', label: '4:5', ratio: 4 / 5 },
  { value: '1.78', label: '16:9', ratio: 16 / 9 },
  { value: '0.56', label: '9:16', ratio: 9 / 16 },
  { value: '1.91', label: '1.91:1', ratio: 1.91 },
]

export function CropDialog({ asset, onClose, onCropped }: { asset: MediaAsset | null; onClose: () => void; onCropped: (a: MediaAsset) => void }) {
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [aspect, setAspect] = useState('1')
  const [area, setArea] = useState<Area | null>(null)
  const [saving, setSaving] = useState(false)
  const insert = useInsert('media_assets')
  const { backend, workspaceId } = useWorkspace()

  const save = async () => {
    if (!asset || !area) return
    setSaving(true)
    try {
      const out = await cropImage(asset.url, area)
      const base = asset.name.replace(/\.[a-z0-9]+$/i, '')
      const url = await backend.uploadFile(workspaceId, await dataUrlToBlob(out.url), `${base}-cropped.jpg`)
      const [created] = await insert.mutateAsync({ type: 'image', url, thumbnail_url: null, name: `${base}-cropped.jpg`, width: out.width, height: out.height, size: out.size, alt_text: asset.alt_text, duration: null, folder: asset.folder })
      toast.success('Saved a cropped copy to your library')
      onCropped(created)
      onClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not crop this image')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={!!asset} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Crop image" description="A cropped copy is saved to your library — the original stays untouched." size="lg">
        <DialogBody>
          <div className="relative h-[320px] overflow-hidden rounded-xl bg-dark sm:h-[380px]">
            {asset && <Cropper image={asset.url} crop={crop} zoom={zoom} aspect={ASPECTS.find((a) => a.value === aspect)!.ratio} onCropChange={setCrop} onZoomChange={setZoom} onCropComplete={(_, px) => setArea(px)} />}
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Segmented size="sm" value={aspect} onChange={setAspect} options={ASPECTS.map((a) => ({ value: a.value, label: a.label }))} />
            <div className="flex flex-1 items-center gap-2">
              <span className="text-xs text-muted-foreground">Zoom</span>
              <Slider aria-label="Zoom" min={1} max={3} step={0.05} value={[zoom]} onValueChange={([z]) => setZoom(z)} />
            </div>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button loading={saving} disabled={!area} onClick={save}><CropIcon /> Save cropped copy</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─── Asset editor (alt text, name, folder) ────────────────────────────────
export function AssetEditDialog({ asset, onClose, folders }: { asset: MediaAsset | null; onClose: () => void; folders: string[] }) {
  return (
    <Dialog open={!!asset} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Edit media details" description="Alt text describes the image for people using screen readers." size="md">
        {asset && <AssetEditForm key={asset.id} asset={asset} folders={folders} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function AssetEditForm({ asset, folders, onClose }: { asset: MediaAsset; folders: string[]; onClose: () => void }) {
  const [alt, setAlt] = useState(asset.alt_text)
  const [name, setName] = useState(asset.name)
  const [folder, setFolder] = useState(asset.folder)
  const update = useUpdate('media_assets', { success: 'Media details saved' })
  return (
    <>
      <DialogBody>
        <div className="flex gap-4">
          <AssetThumb asset={asset} className="size-24 shrink-0 rounded-xl" />
          <div className="min-w-0 space-y-1 text-xs text-muted-foreground">
            <div>{asset.width} × {asset.height}px · {fmt.bytes(asset.size)}</div>
            <div>Added {fmt.date(asset.created_at)}</div>
            {!asset.alt_text && <Badge variant="warning">Missing alt text</Badge>}
          </div>
        </div>
        <Field label="Alt text" hint={`${alt.length}/250 · Describe what’s in the image, not “image of”.`} htmlFor="alt">
          <Textarea id="alt" value={alt} maxLength={250} onChange={(e) => setAlt(e.target.value)} placeholder="e.g. Dentist smiling with a young patient in a bright treatment room" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="File name" htmlFor="fname"><Input id="fname" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Folder" htmlFor="folder" hint="Type a new name to create a folder">
            <Input id="folder" list="asset-folders" value={folder} onChange={(e) => setFolder(e.target.value)} />
            <datalist id="asset-folders">{folders.map((f) => <option key={f} value={f} />)}</datalist>
          </Field>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button loading={update.isPending} disabled={!name.trim()} onClick={() => update.mutate({ id: asset.id, patch: { alt_text: alt.trim(), name: name.trim(), folder: folder.trim() || 'General' } }, { onSuccess: onClose })}>Save</Button>
      </DialogFooter>
    </>
  )
}

// ─── Sortable strip in the composer ───────────────────────────────────────
export function SortableMediaStrip({ items, onReorder, onRemove, onCrop, onEdit, onAdd, disabled }: {
  items: MediaAsset[]
  onReorder: (ids: string[]) => void
  onRemove: (id: string) => void
  onCrop: (a: MediaAsset) => void
  onEdit: (a: MediaAsset) => void
  onAdd: () => void
  disabled?: boolean
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return
    const ids = items.map((i) => i.id)
    onReorder(arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id))))
  }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={items.map((i) => i.id)} strategy={horizontalListSortingStrategy}>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {items.map((a, i) => <SortableThumb key={a.id} asset={a} index={i} onRemove={onRemove} onCrop={onCrop} onEdit={onEdit} disabled={disabled} />)}
          <button type="button" onClick={onAdd} disabled={disabled} className="flex size-24 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border text-xs font-medium text-muted-foreground transition hover:border-primary hover:bg-primary-soft hover:text-foreground disabled:opacity-50">
            <ImagePlus className="size-5" /> Add media
          </button>
        </div>
      </SortableContext>
    </DndContext>
  )
}

function SortableThumb({ asset, index, onRemove, onCrop, onEdit, disabled }: { asset: MediaAsset; index: number; onRemove: (id: string) => void; onCrop: (a: MediaAsset) => void; onEdit: (a: MediaAsset) => void; disabled?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: asset.id, disabled })
  return (
    <motion.div
      ref={setNodeRef}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn('group relative size-24 shrink-0 overflow-hidden rounded-xl ring-1 ring-border', isDragging && 'z-10 shadow-lift ring-2 ring-primary')}
    >
      <AssetThumb asset={asset} className="size-full" />
      <button type="button" {...attributes} {...listeners} aria-label={`Reorder ${asset.name}`} className="absolute left-1 top-1 flex size-6 cursor-grab items-center justify-center rounded-md bg-dark/55 text-white active:cursor-grabbing">
        <GripVertical className="size-3.5" />
      </button>
      <span className="absolute bottom-1 right-1 rounded bg-dark/60 px-1 text-[10px] font-semibold text-white">{index + 1}</span>
      <button type="button" onClick={() => onRemove(asset.id)} aria-label={`Remove ${asset.name}`} className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-md bg-dark/55 text-white opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100">
        <X className="size-3.5" />
      </button>
      <div className="absolute inset-x-1 bottom-1 flex gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
        {asset.type === 'image' && (
          <Tooltip content="Crop"><button type="button" onClick={() => onCrop(asset)} aria-label={`Crop ${asset.name}`} className="flex size-6 items-center justify-center rounded-md bg-white/90 text-dark"><CropIcon className="size-3.5" /></button></Tooltip>
        )}
        <Tooltip content={asset.alt_text ? `Alt: ${asset.alt_text}` : 'Add alt text'}>
          <button type="button" onClick={() => onEdit(asset)} aria-label={`Edit alt text for ${asset.name}`} className={cn('flex size-6 items-center justify-center rounded-md text-dark', asset.alt_text ? 'bg-white/90' : 'bg-warning')}><Type className="size-3.5" /></button>
        </Tooltip>
      </div>
      {!asset.alt_text && <span className="absolute left-1 bottom-1 size-2 rounded-full bg-warning ring-2 ring-white group-hover:hidden" aria-label="Missing alt text" />}
    </motion.div>
  )
}
