// Shared building blocks for the settings module: section cards, permission gate, draft/save bar,
// confirm dialog and a few constants.

import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import type * as React from 'react'
import type { Role } from '@shared/types.ts'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter, Tooltip } from '@/components/ui/overlays'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'

export function SectionCard({ title, description, actions, children, className, bodyClassName }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <Card className={cn('overflow-hidden', className)}>
      <CardHeader className="flex-col gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </CardHeader>
      <div className={cn('p-5 pt-2', bodyClassName)}>{children}</div>
    </Card>
  )
}

/** Wraps a (disabled) control in a tooltip explaining the missing permission. */
export function Gate({ allowed, hint, children, className }: { allowed: boolean; hint: string; children: React.ReactNode; className?: string }) {
  if (allowed) return <>{children}</>
  return (
    <Tooltip content={hint}>
      <span tabIndex={0} className={cn('inline-flex rounded-[10px] focus-visible:outline-2 focus-visible:outline-ring', className)}>{children}</span>
    </Tooltip>
  )
}

export function roleHint(min: Role) {
  return `Requires the ${min[0].toUpperCase() + min.slice(1)} role or higher`
}

/** Local editable copy of server data with dirty tracking. Adopts server changes when not editing. */
export function useDraft<T>(source: T | null | undefined) {
  const [draft, setDraft] = useState<T | null>(() => (source == null ? null : structuredClone(source)))
  const [base, setBase] = useState(() => JSON.stringify(source ?? null))
  const fresh = JSON.stringify(source ?? null)
  useEffect(() => {
    if (JSON.stringify(draft) === base && fresh !== base) {
      setDraft(source == null ? null : structuredClone(source))
      setBase(fresh)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh])
  const dirty = draft != null && JSON.stringify(draft) !== base
  const patch = (p: Partial<T>) => setDraft((d) => (d == null ? d : { ...d, ...p }))
  const markSaved = () => setBase(JSON.stringify(draft))
  const discard = () => setDraft(JSON.parse(base))
  return { draft, setDraft, patch, dirty, markSaved, discard }
}

export function SaveBar({ dirty, saving, onSave, onDiscard, disabled }: { dirty: boolean; saving: boolean; onSave: () => void; onDiscard: () => void; disabled?: boolean }) {
  return (
    <AnimatePresence>
      {dirty && (
        <motion.div
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 24, opacity: 0 }}
          className="glass sticky bottom-4 z-20 mx-auto mt-6 flex max-w-xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 px-4 py-3 shadow-lift"
          role="region"
          aria-label="Unsaved changes"
        >
          <span className="flex items-center gap-2 text-sm font-medium"><span className="size-2 animate-pulse rounded-full bg-primary" />Unsaved changes</span>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={onDiscard} disabled={saving}>Discard</Button>
            <Button size="sm" onClick={onSave} loading={saving} disabled={disabled}>Save changes</Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function ConfirmDialog({
  open, onOpenChange, title, description, confirmLabel = 'Confirm', destructive, loading, onConfirm, children,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  title: string
  description?: React.ReactNode
  confirmLabel?: string
  destructive?: boolean
  loading?: boolean
  onConfirm: () => void
  children?: React.ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" title={title} description={description}>
        {children && <DialogBody>{children}</DialogBody>}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={loading}>Cancel</Button>
          <Button variant={destructive ? 'destructive' : 'default'} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Read an image file into a data URL (persistable preview). Rejects non-images and files over maxBytes. */
export function readImageFile(file: File, maxBytes = 1_000_000): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Please choose an image file (PNG, JPG, SVG or WebP).'))
    if (file.size > maxBytes) return reject(new Error(`Images must be under ${Math.round(maxBytes / 1000)} KB.`))
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(new Error('Could not read that file.'))
    r.readAsDataURL(file)
  })
}

export const HEX_RE = /^#[0-9a-f]{6}$/i

/** Brand palette offered for tags and brand colours (stored as hex on the row). */
export const SWATCHES: { value: string; label: string }[] = [
  { value: '#F57722', label: 'Orange' },
  { value: '#FF9D2A', label: 'Amber' },
  { value: '#67ADED', label: 'Sky blue' },
  { value: '#2F9E6B', label: 'Green' },
  { value: '#D9463B', label: 'Red' },
  { value: '#8B7AD6', label: 'Violet' },
  { value: '#E1306C', label: 'Pink' },
  { value: '#26A5E4', label: 'Cyan' },
  { value: '#393939', label: 'Charcoal' },
  { value: '#5f5f5f', label: 'Grey' },
]

export function SwatchPicker({ value, onChange, disabled, label = 'Colour' }: { value: string; onChange: (v: string) => void; disabled?: boolean; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {SWATCHES.map((s) => {
        const active = s.value.toLowerCase() === value.toLowerCase()
        return (
          <button
            key={s.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={s.label}
            title={s.label}
            disabled={disabled}
            onClick={() => onChange(s.value)}
            className={cn('size-8 rounded-full border-2 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50', active ? 'border-foreground scale-110' : 'border-surface ring-1 ring-border hover:scale-105')}
            style={{ background: s.value }}
          />
        )
      })}
    </div>
  )
}
