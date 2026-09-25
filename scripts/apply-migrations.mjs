// Applies supabase/migrations/*.sql to the hosted project via the Management API, recording each in
// supabase_migrations.schema_migrations (the table the CLI uses) so later `db push` sees them as applied.
// Use this when `supabase db push` can't open a direct database connection (it needs the DB password,
// and its password-free temporary login role can fail on hosted projects).
// Usage: SUPABASE_ACCESS_TOKEN=sbp_... node scripts/apply-migrations.mjs <projectRef> supabase/migrations [--seed supabase/seed.sql]
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const [ref, dir] = process.argv.slice(2)
const seedIdx = process.argv.indexOf('--seed')
const token = process.env.SUPABASE_ACCESS_TOKEN
const q = async (query) => {
  const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ query }),
  })
  const text = await r.text()
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${text.slice(0, 600)}`)
  return text ? JSON.parse(text) : []
}
const lit = (s) => `'${s.replace(/'/g, "''")}'`

await q(`create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);`)
const applied = new Set((await q('select version from supabase_migrations.schema_migrations')).map((r) => r.version))

for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
  const [version, ...rest] = file.replace(/\.sql$/, '').split('_')
  if (applied.has(version)) { console.log(`skip  ${file} (already applied)`); continue }
  const sql = readFileSync(join(dir, file), 'utf8')
  await q(`begin;\n${sql}\n;\ninsert into supabase_migrations.schema_migrations (version, name, statements) values (${lit(version)}, ${lit(rest.join('_'))}, array[${lit(sql)}]);\ncommit;`)
  console.log(`apply ${file} ✓`)
}

if (seedIdx > 0) {
  const seed = readFileSync(process.argv[seedIdx + 1], 'utf8')
  await q(`begin;\n${seed}\n;\ncommit;`)
  console.log('seed ✓')
}
const summary = await q(`select (select count(*) from information_schema.tables where table_schema='public') as public_tables,
  (select count(*) from auth.users) as users, (select count(*) from public.workspaces) as workspaces`)
console.log(JSON.stringify(summary[0]))
