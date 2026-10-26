// WordPress blog channel.
//   step "connect"  { workspaceId, site: { url, username, appPassword } }  (admin)   → verifies and saves the site.
//   step "generate" { workspaceId, channelId, topic, keyword?, words?, tone? } (agent) → AI writes an SEO article (draft row).
//   step "publish"  { workspaceId, id, when? }                                  (agent) → publishes / schedules on WordPress.

import { createClient } from 'npm:@supabase/supabase-js@2'
import { createAdapters } from '../_shared/adapters/registry.ts'
import { decryptToken, encryptToken } from '../_shared/crypto.ts'
import { reportError } from '../_shared/monitoring.ts'
import { cors, json, service } from '../_shared/serve.ts'
import { listCategories, listTags, normaliseSiteUrl, publishArticle, recentPosts, seoChecks, testSite, type WpSecret } from '../_shared/wordpress.ts'

const DEFAULT_SETTINGS = { signature: '', working_hours: 'workspace', ai_agent_id: null, auto_assign: true }
const AI_DAILY_LIMIT = Number(Deno.env.get('AI_DAILY_LIMIT') ?? 300)

async function siteSecret(channelId: string, workspaceId: string) {
  const { data: ch } = await service.from('channels').select('*').eq('id', channelId).eq('workspace_id', workspaceId).eq('type', 'wordpress').maybeSingle()
  if (!ch) throw new Error('WordPress site not found')
  const { data: sec } = await service.from('channel_secrets').select('access_token_encrypted').eq('channel_id', ch.id).maybeSingle()
  if (!sec) throw new Error('Reconnect this WordPress site')
  return { ch, secret: JSON.parse(await decryptToken(sec.access_token_encrypted)) as WpSecret }
}

const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-').slice(0, 70)

function parseJson(text: string) {
  const t = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim()
  const start = t.indexOf('{')
  return JSON.parse(t.slice(start, t.lastIndexOf('}') + 1))
}

async function generate(body: any, userId: string | null) {
  const { ch, secret } = await siteSecret(body.channelId, body.workspaceId)
  const topic = String(body.topic ?? '').trim()
  if (topic.length < 3) throw new Error('Describe the topic for the article')
  const { data: used } = await service.rpc('ai_usage_bump', { ws: body.workspaceId })
  if (typeof used === 'number' && used > AI_DAILY_LIMIT) throw new Error(`Today’s AI limit of ${AI_DAILY_LIMIT} requests is reached. It resets at midnight (UTC).`)

  const [{ data: ws }, { data: knowledge }, categories, tags, posts] = await Promise.all([
    service.from('workspaces').select('name, industry, timezone').eq('id', body.workspaceId).single(),
    service.from('knowledge_items').select('title, content').eq('workspace_id', body.workspaceId).eq('status', 'ready').limit(15),
    listCategories(secret).catch(() => []),
    listTags(secret).catch(() => []),
    recentPosts(secret).catch(() => []),
  ])
  const words = Math.min(2500, Math.max(600, Number(body.words) || 1200))
  const facts = (knowledge ?? []).map((k) => `- ${k.title}: ${k.content}`).join('\n').slice(0, 6000)
  const internal = posts.map((p) => `- ${p.title.rendered.replace(/<[^>]+>/g, '')}: ${p.link}`).join('\n').slice(0, 3000)

  const system = `You are an expert SEO content writer for ${ws?.name ?? 'a business'} (${ws?.industry ?? 'small business'}), an Australian business. Write in Australian English.
Write genuinely helpful, specific, people-first content (Google helpful-content and E-E-A-T guidelines): practical detail, real numbers from the business facts when relevant, no fluff, no keyword stuffing, no fake statistics, no claims the facts don't support.
Business facts (use them; never invent prices or services):
${facts || '- (no business facts provided — keep claims general)'}
Existing articles on the site (link to 2–4 relevant ones naturally, with their exact URLs; never invent URLs):
${internal || '- (none)'}
Existing categories: ${categories.map((c) => c.name).join(', ') || 'none'}
Popular tags: ${tags.slice(0, 40).map((t) => t.name).join(', ') || 'none'}`

  const prompt = `Write a blog article about: "${topic}".
${body.keyword ? `Focus keyword: "${body.keyword}".` : 'Choose the best focus keyword (2–4 words, what a customer would search).'}
Tone: ${body.tone || 'friendly and expert'}. Length: at least ${words} words (never shorter).
SEO rules (must follow): use the EXACT focus keyword phrase, word for word, in the title, the first sentence, one <h2> and the slug; meta_title 45–60 characters; meta_description 130–155 characters.
Structure: engaging intro that uses the focus keyword in the first paragraph; at least 4 <h2> sections (use the keyword in one); short paragraphs; bullet lists where helpful; a "Frequently asked questions" <h2> with 3–5 <h3> questions; a short conclusion with a call to action to contact ${ws?.name ?? 'us'}.
Choose 1–2 categories (prefer existing ones) and 3–6 tags.
Return ONLY JSON with these keys:
{"title": string (≤65 chars, includes keyword), "focus_keyword": string, "slug": string (lowercase, hyphens, includes keyword), "meta_title": string (30–60 chars), "meta_description": string (120–155 chars, includes keyword, ends with a reason to click), "excerpt": string (1–2 sentences), "categories": string[], "tags": string[], "image_alt": string, "content_html": string (the article body HTML using <p>, <h2>, <h3>, <ul>, <li>, <strong>, <a>; no <h1>, no inline styles)}`

  const out = await createAdapters().llm.complete({ system, messages: [{ role: 'user', content: prompt }], maxTokens: 8000 })
  let a: any
  try { a = parseJson(out.text) } catch { throw new Error('The AI response wasn’t complete. Try again (shorter length helps).') }
  const article = {
    title: String(a.title ?? topic).slice(0, 120),
    focus_keyword: String(a.focus_keyword ?? body.keyword ?? '').toLowerCase(),
    slug: slugify(String(a.slug || a.title || topic)),
    meta_title: String(a.meta_title ?? '').slice(0, 70),
    meta_description: String(a.meta_description ?? '').slice(0, 170),
    excerpt: String(a.excerpt ?? ''),
    content: String(a.content_html ?? ''),
    categories: (Array.isArray(a.categories) ? a.categories : []).map(String).slice(0, 3),
    tags: (Array.isArray(a.tags) ? a.tags : []).map(String).slice(0, 8),
    featured_image_alt: String(a.image_alt ?? ''),
  }
  if (article.content.length < 400) throw new Error('The AI returned a very short article. Try again.')
  const image = await findFreeImage(article.focus_keyword || topic)
  const { score } = seoChecks({ title: article.title, slug: article.slug, metaTitle: article.meta_title, metaDescription: article.meta_description, focusKeyword: article.focus_keyword, content: article.content, featuredImageUrl: image })
  const { data: row, error } = await service.from('blog_posts').insert({
    workspace_id: body.workspaceId, channel_id: ch.id, topic, ...article, featured_image_url: image, status: 'draft', seo_score: score, created_by: userId,
  }).select().single()
  if (error) throw error
  return row
}

async function publish(body: any) {
  const { data: post } = await service.from('blog_posts').select('*').eq('id', body.id).eq('workspace_id', body.workspaceId).maybeSingle()
  if (!post) throw new Error('Article not found')
  const { secret } = await siteSecret(post.channel_id, body.workspaceId)
  const when = body.when ?? null
  try {
    const r = await publishArticle(secret, {
      wpPostId: post.wp_post_id, title: post.title, slug: post.slug, content: post.content, excerpt: post.excerpt,
      categories: post.categories, tags: post.tags, featuredImageUrl: post.featured_image_url, featuredImageAlt: post.featured_image_alt,
      when, metaTitle: post.meta_title, metaDescription: post.meta_description, focusKeyword: post.focus_keyword,
    })
    const scheduled = r.status === 'future'
    const { data } = await service.from('blog_posts').update({
      wp_post_id: r.id, url: r.link, status: scheduled ? 'scheduled' : 'published', scheduled_at: scheduled ? when : null,
      published_at: scheduled ? null : new Date().toISOString(), error: null, updated_at: new Date().toISOString(),
    }).eq('id', post.id).select().single()
    return data
  } catch (e) {
    await service.from('blog_posts').update({ status: 'failed', error: e instanceof Error ? e.message : String(e), updated_at: new Date().toISOString() }).eq('id', post.id)
    throw e
  }
}

/** Free featured image (Openverse; public-domain / CC0 only, so no attribution is needed). Best effort. */
async function findFreeImage(query: string): Promise<string | null> {
  try {
    const q = new URLSearchParams({ q: query.slice(0, 80), license: 'cc0,pdm', page_size: '5', mature: 'false', aspect_ratio: 'wide' })
    const r = await fetch(`https://api.openverse.org/v1/images/?${q}`, { headers: { 'user-agent': 'AmarSocialChat/1.0 (+https://app.eoncodigital.com)' } })
    if (!r.ok) return null
    const hit = ((await r.json()).results ?? []).find((x: any) => /^https:/.test(x.url ?? '') && (x.width ?? 0) >= 800)
    return hit?.url ?? null
  } catch {
    return null
  }
}

export interface Autopilot {
  enabled: boolean
  mode: 'approve' | 'auto'
  days: number[] // 0 = Sunday … 6 = Saturday
  hour: number // local hour in the workspace time zone
  words: number
  tone: string
  topics: string[]
  auto_social: boolean
  last_run_date?: string
}

/** AI suggests article ideas that fit the business and avoid what the site already covers. */
async function ideas(workspaceId: string, channelId: string, count = 10): Promise<string[]> {
  const { secret } = await siteSecret(channelId, workspaceId)
  const [{ data: ws }, { data: knowledge }, posts] = await Promise.all([
    service.from('workspaces').select('name, industry').eq('id', workspaceId).single(),
    service.from('knowledge_items').select('title').eq('workspace_id', workspaceId).limit(40),
    recentPosts(secret).catch(() => []),
  ])
  const { data: own } = await service.from('blog_posts').select('title, topic').eq('channel_id', channelId).limit(100)
  const out = await createAdapters().llm.complete({
    system: `You are an SEO content strategist for ${ws?.name} (${ws?.industry}), an Australian business. Plan topic clusters around their services: practical, specific questions real customers search for (costs, how-to, comparisons, local guides, mistakes to avoid).`,
    messages: [{ role: 'user', content: `Services/knowledge: ${(knowledge ?? []).map((k) => k.title).join('; ')}\nAlready written (avoid duplicates): ${[...posts.map((p) => p.title.rendered), ...(own ?? []).map((p) => p.title || p.topic)].join('; ').slice(0, 3000)}\nSuggest ${count} new blog article topics. Return ONLY a JSON array of strings.` }],
    maxTokens: 1200,
  })
  try {
    const t = out.text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '')
    return (JSON.parse(t.slice(t.indexOf('['), t.lastIndexOf(']') + 1)) as unknown[]).map(String).filter((s) => s.length > 5).slice(0, count)
  } catch {
    return []
  }
}

/** When an article goes live, drafts a social post linking to it (for the team to review in Publisher). */
async function socialDraft(post: any) {
  const body = `${post.title}\n\n${post.excerpt || post.meta_description}\n\nRead the full article 👉 ${post.url}`
  await service.from('posts').insert({ workspace_id: post.workspace_id, body, post_type: 'feed', status: 'draft', media_ids: [], recurrence: 'none', tags: ['blog'], created_by: post.created_by })
}

const localParts = (tz: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-AU', { timeZone: tz || 'Australia/Sydney', weekday: 'short', hour: 'numeric', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map((x) => [x.type, x.value]))
  return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(String(p.weekday)), hour: Number(p.hour), date: `${p.year}-${p.month}-${p.day}` }
}

/** Hourly cron: for each site on autopilot whose day/hour has come, write (and optionally publish) the next article. */
async function runAutopilot() {
  const { data: sites } = await service.from('channels').select('*, workspaces!inner(timezone)').eq('type', 'wordpress').neq('status', 'disconnected')
  const done: string[] = []
  for (const ch of sites ?? []) {
    const ap = ch.settings?.autopilot as Autopilot | undefined
    if (!ap?.enabled) continue
    const now = localParts((ch as any).workspaces?.timezone)
    if (!ap.days.includes(now.day) || now.hour < ap.hour || ap.last_run_date === now.date) continue
    try {
      // Mark first so a slow or failing run never repeats within the day.
      const settings = { ...ch.settings, autopilot: { ...ap, last_run_date: now.date } }
      await service.from('channels').update({ settings }).eq('id', ch.id)
      let topics = [...(ap.topics ?? [])]
      if (!topics.length) topics = await ideas(ch.workspace_id, ch.id, 8)
      const topic = topics.shift()
      if (!topic) continue
      await service.from('channels').update({ settings: { ...settings, autopilot: { ...settings.autopilot, topics } } }).eq('id', ch.id)
      const post = await generate({ workspaceId: ch.workspace_id, channelId: ch.id, topic, words: ap.words, tone: ap.tone }, null)
      if (ap.mode === 'auto' && post.seo_score >= 60) {
        const live = await publish({ workspaceId: ch.workspace_id, id: post.id })
        if (ap.auto_social && live?.url) await socialDraft(live)
        await notify(ch.workspace_id, 'New article published', `“${post.title}” is live on ${ch.name}.`)
      } else {
        await notify(ch.workspace_id, 'Article ready for review', `“${post.title}” is waiting in Publisher → Blog.`)
      }
      await telegramNotify(ch, post, ap.mode === 'auto' && post.seo_score >= 60)
      done.push(ch.name)
    } catch (e) {
      reportError('wordpress-autopilot', e, { workspaceId: ch.workspace_id })
      await notify(ch.workspace_id, 'Autopilot couldn’t write today’s article', e instanceof Error ? e.message : String(e))
    }
  }
  return { ran: done }
}

const notify = (workspaceId: string, title: string, body: string) =>
  service.from('notifications').insert({ workspace_id: workspaceId, user_id: null, type: 'system', title, body, link: '/publisher/blog', read: false })

/** Optional Telegram message with Publish / Skip buttons (when a chat is linked and the bot is configured). */
async function telegramNotify(ch: any, post: any, published: boolean) {
  const bot = Deno.env.get('TELEGRAM_BOT_TOKEN')
  const chatId = ch.settings?.autopilot_telegram_chat
  if (!bot || !chatId) return
  const text = published ? `✅ Published on ${ch.name}:\n${post.title}` : `📝 New article ready for ${ch.name}:\n\n${post.title}\nSEO score: ${post.seo_score}\n\nReview: ${Deno.env.get('APP_URL') ?? ''}/publisher/blog`
  await fetch(`https://api.telegram.org/bot${bot}/sendMessage`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, reply_markup: published ? undefined : { inline_keyboard: [[{ text: '✅ Publish', callback_data: `pub:${post.id}` }, { text: '⏭ Skip', callback_data: `skip:${post.id}` }]] } }),
  }).catch(() => undefined)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const authHeader = req.headers.get('Authorization') ?? ''
    const token = authHeader.replace(/^Bearer\s+/i, '')
    // Cron (service key): autopilot. Telegram bot (internal): publish/skip actions and topic requests.
    if (token === Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) {
      const b = await req.json().catch(() => ({}))
      if (b.step === 'autopilot') return json(await runAutopilot())
      if (b.step === 'generate') return json(await generate(b, null))
      if (b.step === 'publish') {
        const live = await publish(b)
        const { data: ch } = await service.from('channels').select('settings').eq('id', live.channel_id).single()
        if (ch?.settings?.autopilot?.auto_social && live.status === 'published') await socialDraft(live)
        return json(live)
      }
      return json({ error: 'Unknown service step' }, 400)
    }
    const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } })
    const { data: auth } = await userClient.auth.getUser(token)
    if (!auth?.user) return json({ error: 'Not signed in' }, 401)
    const body = await req.json().catch(() => ({}))
    if (!body.workspaceId) return json({ error: 'workspaceId is required' }, 400)
    const minRole = body.step === 'connect' ? 'admin' : 'agent'
    const { data: allowed } = await userClient.rpc('has_role', { ws: body.workspaceId, min_role: minRole })
    if (!allowed) return json({ error: `This needs the ${minRole} role or higher` }, 403)

    if (body.step === 'connect') {
      const secret: WpSecret = { url: normaliseSiteUrl(String(body.site?.url ?? '')), username: String(body.site?.username ?? '').trim(), appPassword: String(body.site?.appPassword ?? '') }
      if (!secret.username || !secret.appPassword) throw new Error('Enter the WordPress username and application password')
      const info = await testSite(secret)
      const now = new Date().toISOString()
      const host = new URL(secret.url).hostname
      const { data: existing } = await service.from('channels').select('id, settings').eq('workspace_id', body.workspaceId).eq('type', 'wordpress').eq('external_id', secret.url).maybeSingle()
      const patch = { name: info.siteName, handle: host, status: 'connected', error_message: null, connected_at: now, last_synced_at: now, settings: existing?.settings ?? DEFAULT_SETTINGS }
      const { data: row, error } = existing
        ? await service.from('channels').update(patch).eq('id', existing.id).select().single()
        : await service.from('channels').insert({ workspace_id: body.workspaceId, type: 'wordpress', external_id: secret.url, avatar_url: null, followers: 0, ...patch }).select().single()
      if (error) throw error
      await service.from('channel_secrets').upsert({ channel_id: row.id, workspace_id: body.workspaceId, access_token_encrypted: await encryptToken(JSON.stringify(secret)), updated_at: now })
      return json(row)
    }
    if (body.step === 'generate') return json(await generate(body, auth.user.id))
    if (body.step === 'publish') {
      const live = await publish(body)
      const { data: ch } = await service.from('channels').select('settings').eq('id', live.channel_id).single()
      if (ch?.settings?.autopilot?.auto_social && live.status === 'published') await socialDraft(live)
      return json(live)
    }
    if (body.step === 'ideas') return json({ ideas: await ideas(body.workspaceId, body.channelId, 10) })
    // One-time code to link a Telegram chat to this site (/link CODE in the bot).
    if (body.step === 'telegram-code') {
      const bot = Deno.env.get('TELEGRAM_BOT_TOKEN')
      if (!bot) return json({ error: 'The Telegram bot isn’t set up on this server yet.' }, 400)
      const { data: ch } = await service.from('channels').select('settings').eq('id', body.channelId).eq('workspace_id', body.workspaceId).eq('type', 'wordpress').single()
      const code = crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()
      await service.from('channels').update({ settings: { ...ch?.settings, autopilot_telegram_code: code } }).eq('id', body.channelId)
      const me = await fetch(`https://api.telegram.org/bot${bot}/getMe`).then((r) => r.json()).catch(() => null)
      return json({ code, bot: me?.result?.username ?? null, linked: !!ch?.settings?.autopilot_telegram_chat })
    }
    if (body.step === 'autopilot-settings') {
      const { data: isManager } = await userClient.rpc('has_role', { ws: body.workspaceId, min_role: 'manager' })
      if (!isManager) return json({ error: 'Only managers can change autopilot settings' }, 403)
      const { data: ch } = await service.from('channels').select('settings').eq('id', body.channelId).eq('workspace_id', body.workspaceId).eq('type', 'wordpress').single()
      const a = body.autopilot ?? {}
      const autopilot: Autopilot = {
        enabled: !!a.enabled, mode: a.mode === 'auto' ? 'auto' : 'approve',
        days: (Array.isArray(a.days) ? a.days : [1, 4]).map(Number).filter((d: number) => d >= 0 && d <= 6),
        hour: Math.min(23, Math.max(0, Number(a.hour ?? 9))), words: Math.min(2500, Math.max(600, Number(a.words) || 1200)),
        tone: String(a.tone || 'friendly and expert'), topics: (Array.isArray(a.topics) ? a.topics : []).map(String).filter(Boolean).slice(0, 100),
        auto_social: !!a.auto_social, last_run_date: ch?.settings?.autopilot?.last_run_date,
      }
      await service.from('channels').update({ settings: { ...ch?.settings, autopilot } }).eq('id', body.channelId)
      return json({ autopilot })
    }
    return json({ error: 'Unknown step' }, 400)
  } catch (e) {
    reportError('wordpress', e)
    return json({ error: e instanceof Error ? e.message : String(e) }, 400)
  }
})
