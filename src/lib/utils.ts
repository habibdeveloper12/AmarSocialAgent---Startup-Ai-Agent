import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { differenceInMinutes, format, formatDistanceToNowStrict, isToday, isYesterday } from 'date-fns'
import { enAU } from 'date-fns/locale'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const nf = new Intl.NumberFormat('en-AU')
const nfCompact = new Intl.NumberFormat('en-AU', { notation: 'compact', maximumFractionDigits: 1 })

export const fmt = {
  number: (n: number) => nf.format(Math.round(n)),
  compact: (n: number) => nfCompact.format(n),
  currency: (n: number, currency = 'AUD', dp?: number) =>
    new Intl.NumberFormat('en-AU', { style: 'currency', currency, maximumFractionDigits: dp ?? (Math.abs(n) >= 1000 ? 0 : 2), minimumFractionDigits: dp ?? 0 }).format(n),
  percent: (n: number, dp = 1) => `${(n * 100).toFixed(dp)}%`,
  date: (iso: string | null | undefined, pattern = 'd MMM yyyy') => (iso ? format(new Date(iso), pattern, { locale: enAU }) : '—'),
  dateTime: (iso: string | null | undefined) => (iso ? format(new Date(iso), 'd MMM yyyy, h:mm a', { locale: enAU }) : '—'),
  time: (iso: string) => format(new Date(iso), 'h:mm a', { locale: enAU }),
  relative: (iso: string | null | undefined) => {
    if (!iso) return '—'
    const d = new Date(iso)
    const mins = differenceInMinutes(new Date(), d)
    if (mins >= 0 && mins < 1) return 'just now'
    return formatDistanceToNowStrict(d, { addSuffix: true, locale: enAU })
  },
  /** Inbox-style short timestamp: 3:42 pm / Yesterday / Mon / 12 Sep */
  short: (iso: string) => {
    const d = new Date(iso)
    if (isToday(d)) return format(d, 'h:mm a', { locale: enAU })
    if (isYesterday(d)) return 'Yesterday'
    if (differenceInMinutes(new Date(), d) < 6 * 1440) return format(d, 'EEE', { locale: enAU })
    return format(d, 'd MMM', { locale: enAU })
  },
  duration: (sec: number) => {
    if (sec < 60) return `${sec}s`
    const m = Math.floor(sec / 60)
    const s = sec % 60
    return m < 60 ? `${m}m ${String(s).padStart(2, '0')}s` : `${Math.floor(m / 60)}h ${m % 60}m`
  },
  bytes: (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`),
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
}

export function sum<T>(arr: T[], f: (x: T) => number) {
  return arr.reduce((s, x) => s + f(x), 0)
}

export function groupBy<T, K extends string | number>(arr: T[], f: (x: T) => K): Record<K, T[]> {
  return arr.reduce((acc, x) => {
    const k = f(x)
    ;(acc[k] ||= []).push(x)
    return acc
  }, {} as Record<K, T[]>)
}

export function downloadFile(filename: string, content: string, type = 'text/csv') {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
