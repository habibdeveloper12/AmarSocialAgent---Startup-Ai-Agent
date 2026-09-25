// Dev helper: log in as a demo user, visit routes, save screenshots and report console errors.
//   node scripts/shot.mjs <outDir> [--dark] [--mobile] [--user owner] /route1 /route2 ...
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const out = args.shift()
const dark = args.includes('--dark')
const mobile = args.includes('--mobile')
const userIdx = args.indexOf('--user')
const user = userIdx >= 0 ? args[userIdx + 1] : 'owner'
const routes = args.filter((a, i) => a.startsWith('/') && args[i - 1] !== '--user')
const base = process.env.BASE_URL ?? 'http://localhost:5180'
mkdirSync(out, { recursive: true })

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, colorScheme: dark ? 'dark' : 'light' })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', (e) => errors.push(String(e)))

await page.goto(`${base}/login`)
await page.getByRole('button', { name: new RegExp(user === 'owner' ? 'Habibur' : user, 'i') }).first().click()
await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15000 })
await page.waitForTimeout(1200)

for (const r of routes) {
  await page.goto(`${base}${r}`)
  await page.waitForTimeout(1800)
  const name = (r === '/' ? 'dashboard' : r.replace(/^\//, '').replace(/[/?=&]/g, '_')) + (dark ? '-dark' : '') + (mobile ? '-mobile' : '')
  await page.screenshot({ path: join(out, `${name}.png`), fullPage: false })
  console.log('shot', name)
}
console.log(errors.length ? `CONSOLE ERRORS (${errors.length}):\n` + [...new Set(errors)].slice(0, 20).join('\n') : 'no console errors')
await browser.close()
