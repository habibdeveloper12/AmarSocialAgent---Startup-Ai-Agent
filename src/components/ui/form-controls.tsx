// Select, Switch, Checkbox, Slider, Tabs, RadioGroup, SegmentedControl, Avatar.

import * as AvatarPrimitive from '@radix-ui/react-avatar'
import * as CheckboxPrimitive from '@radix-ui/react-checkbox'
import * as RadioPrimitive from '@radix-ui/react-radio-group'
import * as SelectPrimitive from '@radix-ui/react-select'
import * as SliderPrimitive from '@radix-ui/react-slider'
import * as SwitchPrimitive from '@radix-ui/react-switch'
import * as TabsPrimitive from '@radix-ui/react-tabs'
import { Check, ChevronDown } from 'lucide-react'
import { motion } from 'framer-motion'
import * as React from 'react'
import { avatarColour } from '@shared/content.ts'
import { cn, initials } from '@/lib/utils'
import { inputClass } from './primitives'

// ─── Select ────────────────────────────────────────────────────────────────
export interface SelectOption {
  value: string
  label: React.ReactNode
  disabled?: boolean
}

export function Select({
  value, onValueChange, options, placeholder = 'Select…', className, triggerClassName, disabled, id, 'aria-label': ariaLabel,
}: {
  value: string | undefined
  onValueChange: (v: string) => void
  options: SelectOption[]
  placeholder?: string
  className?: string
  triggerClassName?: string
  disabled?: boolean
  id?: string
  'aria-label'?: string
}) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectPrimitive.Trigger id={id} aria-label={ariaLabel} className={cn(inputClass, 'items-center justify-between gap-2 text-left [&>span]:truncate', triggerClassName, className)}>
        <SelectPrimitive.Value placeholder={<span className="text-muted-foreground">{placeholder}</span>} />
        <SelectPrimitive.Icon><ChevronDown className="size-4 shrink-0 text-muted-foreground" /></SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content position="popper" sideOffset={6} className="glass z-[60] max-h-80 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-border/60 shadow-lift data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <SelectPrimitive.Viewport className="p-1">
            {options.map((o) => (
              <SelectPrimitive.Item key={o.value} value={o.value} disabled={o.disabled} className="relative flex cursor-pointer select-none items-center gap-2 rounded-lg py-2 pl-8 pr-3 text-sm outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-muted">
                <span className="absolute left-2.5 flex size-4 items-center justify-center">
                  <SelectPrimitive.ItemIndicator><Check className="size-4 text-primary" /></SelectPrimitive.ItemIndicator>
                </span>
                <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  )
}

// ─── Switch ────────────────────────────────────────────────────────────────
export const Switch = React.forwardRef<React.ComponentRef<typeof SwitchPrimitive.Root>, React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>>(({ className, ...p }, ref) => (
  <SwitchPrimitive.Root
    ref={ref}
    className={cn('peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-neutral-brand dark:data-[state=unchecked]:bg-[#555]', className)}
    {...p}
  >
    <SwitchPrimitive.Thumb className="pointer-events-none block size-5 rounded-full bg-white shadow-md ring-0 transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0" />
  </SwitchPrimitive.Root>
))
Switch.displayName = 'Switch'

// ─── Checkbox ──────────────────────────────────────────────────────────────
export const Checkbox = React.forwardRef<React.ComponentRef<typeof CheckboxPrimitive.Root>, React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>>(({ className, ...p }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    className={cn('peer size-[18px] shrink-0 rounded-[5px] border-[1.5px] border-muted-foreground/60 bg-surface transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary', className)}
    {...p}
  >
    <CheckboxPrimitive.Indicator className="flex items-center justify-center text-dark">
      {p.checked === 'indeterminate' ? <span className="h-0.5 w-2.5 rounded bg-dark" /> : <Check className="size-3.5" strokeWidth={3} />}
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
))
Checkbox.displayName = 'Checkbox'

// ─── Slider ────────────────────────────────────────────────────────────────
export function Slider({ className, ...p }: React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>) {
  return (
    <SliderPrimitive.Root className={cn('relative flex w-full touch-none select-none items-center py-2', className)} {...p}>
      <SliderPrimitive.Track className="relative h-2 w-full grow overflow-hidden rounded-full bg-muted">
        <SliderPrimitive.Range className="absolute h-full bg-brand-gradient" />
      </SliderPrimitive.Track>
      {(p.value ?? p.defaultValue ?? [0]).map((_, i) => (
        <SliderPrimitive.Thumb key={i} aria-label={p['aria-label'] ?? 'Value'} className="block size-5 rounded-full border-2 border-primary bg-white shadow-md transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" />
      ))}
    </SliderPrimitive.Root>
  )
}

// ─── Tabs ──────────────────────────────────────────────────────────────────
export const Tabs = TabsPrimitive.Root
export const TabsContent = ({ className, ...p }: React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>) => (
  <TabsPrimitive.Content className={cn('outline-none data-[state=active]:animate-in data-[state=active]:fade-in-0 duration-200', className)} {...p} />
)
export function TabsList({ className, ...p }: React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List className={cn('inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl bg-muted p-1', className)} {...p} />
}
export function TabsTrigger({ className, ...p }: React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] font-medium text-muted-foreground transition-all hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-[state=active]:bg-surface data-[state=active]:text-foreground data-[state=active]:shadow-soft [&_svg]:size-4', className)}
      {...p}
    />
  )
}

/** Underline-style tabs for page-level navigation. */
export function UnderlineTabs({ tabs, value, onChange, className }: { tabs: { value: string; label: React.ReactNode; count?: number }[]; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <div role="tablist" className={cn('flex gap-1 overflow-x-auto border-b border-border', className)}>
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn('relative whitespace-nowrap px-3 pb-2.5 pt-1 text-sm font-medium transition-colors', value === t.value ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}
        >
          <span className="inline-flex items-center gap-1.5">
            {t.label}
            {t.count != null && <span className="rounded-full bg-muted px-1.5 text-[11px] font-semibold text-muted-foreground">{t.count}</span>}
          </span>
          {value === t.value && <motion.span layoutId={`ul-${tabs.map((x) => x.value).join('')}`} className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary" />}
        </button>
      ))}
    </div>
  )
}

// ─── Segmented control ─────────────────────────────────────────────────────
export function Segmented<T extends string>({ options, value, onChange, className, size = 'default' }: { options: { value: T; label: React.ReactNode; icon?: React.ReactNode }[]; value: T; onChange: (v: T) => void; className?: string; size?: 'sm' | 'default' }) {
  return (
    <div role="radiogroup" className={cn('inline-flex rounded-[10px] bg-muted p-0.5', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn('relative inline-flex items-center gap-1.5 rounded-lg font-medium transition-colors [&_svg]:size-4', size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-[13px]', value === o.value ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}
        >
          {value === o.value && <motion.span layoutId={`seg-${options.map((x) => x.value).join('')}`} className="absolute inset-0 rounded-lg bg-surface shadow-soft" transition={{ type: 'spring', bounce: 0.15, duration: 0.35 }} />}
          <span className="relative inline-flex items-center gap-1.5">{o.icon}{o.label}</span>
        </button>
      ))}
    </div>
  )
}

// ─── Radio group ───────────────────────────────────────────────────────────
export function RadioCards<T extends string>({ options, value, onChange, className }: { options: { value: T; label: React.ReactNode; description?: React.ReactNode; icon?: React.ReactNode; disabled?: boolean }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <RadioPrimitive.Root value={value} onValueChange={(v) => onChange(v as T)} className={cn('grid gap-2', className)}>
      {options.map((o) => (
        <RadioPrimitive.Item
          key={o.value}
          value={o.value}
          disabled={o.disabled}
          className="flex items-start gap-3 rounded-xl border border-border bg-surface p-3 text-left transition hover:border-muted-foreground/50 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary-soft"
        >
          {o.icon && <span className="mt-0.5 text-foreground [&_svg]:size-5">{o.icon}</span>}
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{o.label}</span>
            {o.description && <span className="mt-0.5 block text-xs text-muted-foreground">{o.description}</span>}
          </span>
          <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border-[1.5px] border-muted-foreground/60">
            <RadioPrimitive.Indicator className="size-2 rounded-full bg-primary" />
          </span>
        </RadioPrimitive.Item>
      ))}
    </RadioPrimitive.Root>
  )
}

// ─── Avatar ────────────────────────────────────────────────────────────────
export function Avatar({ name, src, size = 36, className, ring }: { name: string; src?: string | null; size?: number; className?: string; ring?: boolean }) {
  const bg = avatarColour(name)
  return (
    <AvatarPrimitive.Root className={cn('relative inline-flex shrink-0 overflow-hidden rounded-full', ring && 'ring-2 ring-surface', className)} style={{ width: size, height: size }}>
      {src && <AvatarPrimitive.Image src={src} alt={name} className="size-full object-cover" />}
      <AvatarPrimitive.Fallback className="flex size-full items-center justify-center font-semibold text-dark" style={{ background: bg, fontSize: Math.max(10, size * 0.38) }}>
        {initials(name)}
      </AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  )
}
