import { AnimatePresence, motion } from 'framer-motion'
import Papa from 'papaparse'
import { AlertTriangle, ArrowRight, CheckCircle2, FileSpreadsheet, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import type { Contact, LeadStatus } from '@shared/types.ts'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/form-controls'
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/overlays'
import { Badge } from '@/components/ui/primitives'
import { cn, downloadFile } from '@/lib/utils'
import { CONTACT_FIELDS, LEAD_STATUSES, blankContact, useBulk } from './lib'
import { useWorkspace } from '@/app/session'

type Step = 'upload' | 'map' | 'done'
type FieldKey = (typeof CONTACT_FIELDS)[number]['key']

const GUESS: [RegExp, FieldKey][] = [
  [/^(full.?)?name$|^contact$/i, 'name'],
  [/e-?mail/i, 'email'],
  [/phone|mobile|cell/i, 'phone'],
  [/company|business|organi[sz]ation/i, 'company'],
  [/city|suburb|town|location/i, 'city'],
  [/status|stage/i, 'lead_status'],
  [/score/i, 'lead_score'],
  [/value|amount|deal/i, 'deal_value'],
  [/tag|label/i, 'tags'],
  [/source|origin|channel/i, 'source'],
]

const SAMPLE = 'name,email,phone,company,city,status,tags,source\nOlivia Harris,olivia.harris@example.com,+61 412 345 678,,Surry Hills,new,"whitening, lead",website\nLiam Patel,liam@patelplumbing.com.au,+61 433 222 111,Patel Plumbing,Parramatta,contacted,vip,referral\n'

export function ImportDialog({ open, onOpenChange, existing }: { open: boolean; onOpenChange: (o: boolean) => void; existing: Contact[] }) {
  const { db, invalidate } = useBulk()
  const { workspaceId } = useWorkspace()
  const fileRef = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState<Step>('upload')
  const [fileName, setFileName] = useState('')
  const [headers, setHeaders] = useState<string[]>([])
  const [rows, setRows] = useState<Record<string, string>[]>([])
  const [mapping, setMapping] = useState<Record<string, FieldKey>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [result, setResult] = useState<{ imported: number; duplicates: number; invalid: number; failed: number } | null>(null)

  const reset = () => {
    setStep('upload'); setFileName(''); setHeaders([]); setRows([]); setMapping({}); setError(null); setResult(null)
  }
  const close = (o: boolean) => {
    onOpenChange(o)
    if (!o) setTimeout(reset, 250)
  }

  const handleFile = (file: File) => {
    setError(null)
    if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
      setError('Please choose a .csv file.')
      return
    }
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: 'greedy',
      complete: (res) => {
        const hs = (res.meta.fields ?? []).filter(Boolean)
        if (!hs.length || !res.data.length) {
          setError('We couldn’t find any rows in that file. Make sure the first row contains column headings.')
          return
        }
        const used = new Set<FieldKey>()
        const m: Record<string, FieldKey> = {}
        for (const h of hs) {
          const g = GUESS.find(([re, k]) => re.test(h.trim()) && !used.has(k))?.[1] ?? 'skip'
          if (g !== 'skip') used.add(g)
          m[h] = g
        }
        setFileName(file.name); setHeaders(hs); setRows(res.data); setMapping(m); setStep('map')
      },
      error: (e) => setError(e.message),
    })
  }

  const mapped = Object.values(mapping)
  const hasIdentity = mapped.includes('name') || mapped.includes('email')

  const runImport = async () => {
    setBusy(true)
    const emails = new Set(existing.map((c) => c.email?.toLowerCase()).filter(Boolean))
    let duplicates = 0, invalid = 0
    const toInsert: Partial<Contact>[] = []
    for (const r of rows) {
      const c: Partial<Contact> = { ...blankContact(), source: 'import' }
      for (const [h, key] of Object.entries(mapping)) {
        const raw = (r[h] ?? '').trim()
        if (key === 'skip' || !raw) continue
        if (key === 'tags') c.tags = raw.split(/[,;|]/).map((t) => t.trim().toLowerCase()).filter(Boolean)
        else if (key === 'lead_score') c.lead_score = Math.max(0, Math.min(100, Math.round(Number(raw) || 0)))
        else if (key === 'deal_value') c.deal_value = Number(raw.replace(/[^0-9.]/g, '')) || 0
        else if (key === 'lead_status') c.lead_status = (LEAD_STATUSES.find((s) => s.value === raw.toLowerCase() || s.label.toLowerCase() === raw.toLowerCase())?.value ?? 'new') as LeadStatus
        else (c as Record<string, unknown>)[key] = raw
      }
      if (!c.name && c.email) c.name = c.email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (x) => x.toUpperCase())
      if (!c.name) { invalid++; continue }
      const e = c.email?.toLowerCase()
      if (e && emails.has(e)) { duplicates++; continue }
      if (e) emails.add(e)
      toInsert.push(c)
    }
    let imported = 0, failed = 0
    try {
      // Insert in batches so big files don't stall the UI.
      for (let i = 0; i < toInsert.length; i += 200) {
        const batch = toInsert.slice(i, i + 200)
        await db.insert('contacts', batch.map((b) => ({ ...b, workspace_id: workspaceId }))).then((r) => (imported += r.length))
      }
    } catch {
      failed = toInsert.length - imported
    }
    invalidate(['contacts'])
    setResult({ imported, duplicates, invalid, failed })
    setBusy(false)
    setStep('done')
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent size="xl" title="Import contacts" description="Upload a CSV, match its columns to contact fields, then import.">
        <div className="flex items-center gap-2 border-b border-border/60 px-6 py-3 text-xs font-medium">
          {(['upload', 'map', 'done'] as Step[]).map((s, i) => (
            <span key={s} className="flex items-center gap-2">
              {i > 0 && <ArrowRight className="size-3.5 text-muted-foreground" />}
              <span className={cn('rounded-full px-2.5 py-1', step === s ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>
                {i + 1}. {s === 'upload' ? 'Upload' : s === 'map' ? 'Map & preview' : 'Summary'}
              </span>
            </span>
          ))}
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }}>
            {step === 'upload' && (
              <DialogBody>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f) }}
                  className={cn('flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-14 text-center transition', drag ? 'border-primary bg-primary-soft' : 'border-border hover:border-muted-foreground/50 hover:bg-muted/50')}
                >
                  <span className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-brand-gradient text-dark shadow-soft"><Upload className="size-6" /></span>
                  <span className="font-semibold">Drop a CSV here or click to browse</span>
                  <span className="mt-1 text-sm text-muted-foreground">First row must contain column headings. Up to 10,000 rows.</span>
                </button>
                <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = '' }} />
                {error && <p className="flex items-center gap-2 text-sm text-danger"><AlertTriangle className="size-4" />{error}</p>}
                <Button variant="link" onClick={() => downloadFile('contacts-sample.csv', SAMPLE)}>Download a sample CSV</Button>
              </DialogBody>
            )}
            {step === 'map' && (
              <DialogBody>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <FileSpreadsheet className="size-4 text-muted-foreground" />
                  <span className="font-medium">{fileName}</span>
                  <Badge variant="muted">{rows.length} rows</Badge>
                  <Badge variant="muted">{headers.length} columns</Badge>
                </div>
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50">
                      <tr>
                        {headers.map((h) => (
                          <th key={h} className="min-w-[170px] px-3 py-2.5 text-left align-top">
                            <div className="mb-1.5 truncate text-xs font-semibold text-muted-foreground">{h}</div>
                            <Select
                              aria-label={`Map column ${h}`}
                              triggerClassName={cn('h-8 text-[13px]', mapping[h] !== 'skip' && 'border-primary')}
                              value={mapping[h]}
                              onValueChange={(v) => setMapping({ ...mapping, [h]: v as FieldKey })}
                              options={CONTACT_FIELDS.map((f) => ({ value: f.key, label: f.label, disabled: f.key !== 'skip' && f.key !== mapping[h] && mapped.includes(f.key) }))}
                            />
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(0, 5).map((r, i) => (
                        <tr key={i} className="border-t border-border/60">
                          {headers.map((h) => (
                            <td key={h} className={cn('max-w-[220px] truncate px-3 py-2', mapping[h] === 'skip' && 'text-muted-foreground line-through decoration-muted-foreground/40')}>{r[h] || '—'}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-muted-foreground">
                  Previewing the first {Math.min(5, rows.length)} rows. Rows whose email already exists are skipped so you don’t create duplicates.
                </p>
                {!hasIdentity && <p className="flex items-center gap-2 text-sm text-danger"><AlertTriangle className="size-4" />Map at least a Name or Email column to continue.</p>}
              </DialogBody>
            )}
            {step === 'done' && result && (
              <DialogBody className="py-8 text-center">
                <motion.span initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring' }} className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-success-soft text-success">
                  <CheckCircle2 className="size-7" />
                </motion.span>
                <h3 className="text-lg font-semibold">Import complete</h3>
                <div className="mx-auto mt-5 grid max-w-lg grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    ['Imported', result.imported, 'text-[#1f7a52] dark:text-[#7fd8ad]'],
                    ['Duplicates skipped', result.duplicates, ''],
                    ['Missing name', result.invalid, ''],
                    ['Failed', result.failed, result.failed ? 'text-danger' : ''],
                  ].map(([l, v, c]) => (
                    <div key={l as string} className="rounded-xl bg-muted/70 px-3 py-3">
                      <div className={cn('text-2xl font-bold tabular-nums', c as string)}>{v}</div>
                      <div className="text-xs text-muted-foreground">{l}</div>
                    </div>
                  ))}
                </div>
              </DialogBody>
            )}
          </motion.div>
        </AnimatePresence>
        <DialogFooter>
          {step === 'map' && <Button variant="ghost" className="mr-auto" onClick={reset}>Choose another file</Button>}
          {step === 'done' ? (
            <>
              <Button variant="outline" onClick={reset}>Import another</Button>
              <Button onClick={() => close(false)}>Done</Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => close(false)}>Cancel</Button>
              {step === 'map' && <Button onClick={runImport} loading={busy} disabled={!hasIdentity}>Import {rows.length} rows</Button>}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
