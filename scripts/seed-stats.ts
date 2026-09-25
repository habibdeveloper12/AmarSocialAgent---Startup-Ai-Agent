import { generateSeed } from '../supabase/functions/_shared/core/seed.ts'
const t = Date.now()
const d = generateSeed()
const out: Record<string, string> = {}
for (const [k, v] of Object.entries(d)) {
  const byWs: Record<string, number> = {}
  for (const r of v as any[]) byWs[(r.workspace_id ?? 'global').slice(-1)] = (byWs[(r.workspace_id ?? 'global').slice(-1)] ?? 0) + 1
  out[k] = JSON.stringify(byWs)
}
console.table(out)
console.log('ms', Date.now() - t, 'json KB', Math.round(JSON.stringify(d).length / 1024))
