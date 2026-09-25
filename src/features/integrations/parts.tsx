// Small building blocks shared across the integrations module.

import { Check, Copy } from 'lucide-react'
import { useState, type ReactElement, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter, Tooltip } from '@/components/ui/overlays'
import { useWorkspace } from '@/app/session'
import { permissionHint } from '@/lib/permissions'
import { cn } from '@/lib/utils'
import type { IntegrationDef } from './catalogue'

/** Disables (never hides) a control when the role can't manage integrations and explains why. */
export function Guarded({ children, className }: { children: (disabled: boolean) => ReactElement; className?: string }) {
  const { can } = useWorkspace()
  if (can('integrations.manage')) return children(false)
  return (
    <Tooltip content={permissionHint('integrations.manage')}>
      <span tabIndex={0} className={className ?? 'inline-flex cursor-not-allowed rounded-[10px] focus-visible:outline-2 focus-visible:outline-ring'}>
        {children(true)}
      </span>
    </Tooltip>
  )
}

/** Lettermark brand tile (no third-party logo assets). */
export function AppTile({ def, size = 40, className }: { def: IntegrationDef; size?: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label={def.name}
      className={cn('inline-flex shrink-0 items-center justify-center rounded-[28%] font-extrabold leading-none tracking-tight shadow-soft', className)}
      style={{ width: size, height: size, background: def.colour, color: def.onColour, fontSize: size * (def.monogram.length > 1 ? 0.36 : 0.46) }}
    >
      {def.monogram}
    </span>
  )
}

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel = 'Confirm', onConfirm, loading }: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  description: ReactNode
  confirmLabel?: string
  onConfirm: () => void
  loading?: boolean
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title} size="sm">
        <DialogBody><div className="text-sm text-muted-foreground">{description}</div></DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="destructive" onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function CopyButton({ value, label = 'Copy', className, iconOnly, disabled }: { value: string; label?: string; className?: string; iconOnly?: boolean; disabled?: boolean }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      toast.success('Copied to clipboard')
      setTimeout(() => setCopied(false), 1600)
    } catch {
      toast.error('Couldn’t access the clipboard — select the text and copy it manually')
    }
  }
  return (
    <Button type="button" variant="outline" size={iconOnly ? 'icon-sm' : 'sm'} className={className} disabled={disabled} onClick={copy} aria-label={iconOnly ? label : undefined}>
      {copied ? <Check /> : <Copy />}
      {!iconOnly && (copied ? 'Copied' : label)}
    </Button>
  )
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
export function randomToken(length: number, alphabet = ALPHABET) {
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')
}

export const newWebhookSecret = () => 'whsec_' + randomToken(24, '0123456789abcdef')

/** SHA-256 hex digest (falls back to a non-cryptographic marker when SubtleCrypto is unavailable). */
export async function sha256(value: string) {
  if (!crypto?.subtle) return 'plain:' + value.length
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
}

export const nowIso = () => new Date().toISOString()
