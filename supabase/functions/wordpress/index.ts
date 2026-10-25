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

async function generate(body: any, userId: string) {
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
  const { score } = seoChecks({ title: article.title, slug: article.slug, metaTitle: article.meta_title, metaDescription: article.meta_description, focusKeyword: article.focus_keyword, content: article.content, featuredImageUrl: null })
  const { data: row, error } = await service.from('blog_posts').insert({
    workspace_id: body.workspaceId, channel_id: ch.id, topic, ...article, status: 'draft', seo_score: score, created_by: userId,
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const authHeader = req.headers.get('Authorization') ?? ''
    const token = authHeader.replace(/^Bearer\s+/i, '')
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
    if (body.step === 'publish') return json(await publish(body))
    return json({ error: 'Unknown step' }, 400)
  } catch (e) {
    reportError('wordpress', e)
    return json({ error: e instanceof Error ? e.message : String(e) }, 400)
  }
})
