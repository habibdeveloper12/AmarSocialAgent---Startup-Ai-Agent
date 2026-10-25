// WordPress REST API client (Application Passwords) + SEO scoring for AI-written articles. Deno only.

export interface WpSecret { url: string; username: string; appPassword: string }

export const normaliseSiteUrl = (u: string) => {
  let s = u.trim().replace(/\/+$/, '')
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`
  return s
}

async function wp<T = any>(s: WpSecret, path: string, init: { method?: string; body?: unknown; raw?: BodyInit; headers?: Record<string, string>; query?: Record<string, string> } = {}): Promise<T> {
  const url = new URL(`${s.url}/wp-json/wp/v2/${path.replace(/^\//, '')}`)
  for (const [k, v] of Object.entries(init.query ?? {})) url.searchParams.set(k, v)
  const res = await fetch(url, {
    method: init.method ?? 'GET',
    headers: {
      authorization: `Basic ${btoa(`${s.username}:${s.appPassword.replace(/\s+/g, '')}`)}`,
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...init.headers,
    },
    body: init.raw ?? (init.body ? JSON.stringify(init.body) : undefined),
  })
  const text = await res.text()
  let json: any
  try { json = text ? JSON.parse(text) : {} } catch { json = null }
  if (!res.ok || json === null) {
    if (res.status === 401 || res.status === 403) throw new Error('WordPress rejected the username or application password. Check them, and that your user can publish posts.')
    if (res.status === 404) throw new Error('WordPress REST API not found at this address. Check the site URL, and that permalinks / the REST API aren’t disabled by a security plugin.')
    throw new Error(json?.message ? `WordPress: ${json.message}` : `WordPress error ${res.status}${json === null ? ' (the site didn’t return JSON — a security plugin or firewall may be blocking the API)' : ''}`)
  }
  return json as T
}

export async function testSite(s: WpSecret) {
  const me = await wp(s, 'users/me', { query: { context: 'edit' } })
  const caps = me.capabilities ?? {}
  if (!caps.publish_posts && !caps.edit_posts) throw new Error('This WordPress user can’t publish posts. Use an Editor or Administrator account.')
  const site = await fetch(`${s.url}/wp-json`).then((r) => r.json()).catch(() => ({}))
  return { userName: me.name as string, siteName: (site.name as string) || new URL(s.url).hostname }
}

export interface Taxonomy { id: number; name: string; count: number }
export const listCategories = (s: WpSecret) => wp<Taxonomy[]>(s, 'categories', { query: { per_page: '100', _fields: 'id,name,count' } })
export const listTags = (s: WpSecret) => wp<Taxonomy[]>(s, 'tags', { query: { per_page: '100', orderby: 'count', order: 'desc', _fields: 'id,name,count' } })
export const recentPosts = (s: WpSecret) =>
  wp<{ id: number; link: string; title: { rendered: string } }[]>(s, 'posts', { query: { per_page: '30', _fields: 'id,link,title', status: 'publish' } })

/** Finds terms by name (case-insensitive), creating any that don't exist yet. */
async function termIds(s: WpSecret, kind: 'categories' | 'tags', names: string[]) {
  if (!names.length) return []
  const existing = await wp<Taxonomy[]>(s, kind, { query: { per_page: '100', _fields: 'id,name' } })
  const ids: number[] = []
  for (const name of names.map((n) => n.trim()).filter(Boolean)) {
    const hit = existing.find((t) => t.name.toLowerCase() === name.toLowerCase())
    if (hit) ids.push(hit.id)
    else {
      try { ids.push((await wp<{ id: number }>(s, kind, { method: 'POST', body: { name } })).id) } catch { /* no permission to create: skip */ }
    }
  }
  return ids
}

async function uploadFeatured(s: WpSecret, imageUrl: string, alt: string, slug: string) {
  const img = await fetch(imageUrl)
  if (!img.ok) throw new Error('Couldn’t download the featured image')
  const type = img.headers.get('content-type') ?? 'image/jpeg'
  const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg'
  const media = await wp<{ id: number }>(s, 'media', { method: 'POST', raw: await img.arrayBuffer(), headers: { 'content-type': type, 'content-disposition': `attachment; filename="${slug || 'featured'}.${ext}"` } })
  if (alt) await wp(s, `media/${media.id}`, { method: 'POST', body: { alt_text: alt } }).catch(() => undefined)
  return media.id
}

/** Creates or updates the post. `when` in the future → WordPress schedules it itself (status "future"). */
export async function publishArticle(s: WpSecret, a: {
  wpPostId: number | null; title: string; slug: string; content: string; excerpt: string; categories: string[]; tags: string[]
  featuredImageUrl: string | null; featuredImageAlt: string; when: string | null; metaTitle: string; metaDescription: string; focusKeyword: string
}) {
  const future = a.when && new Date(a.when).getTime() > Date.now() + 60_000
  const body: Record<string, unknown> = {
    title: a.title, slug: a.slug, content: a.content, excerpt: a.excerpt,
    status: future ? 'future' : 'publish', ...(future ? { date_gmt: new Date(a.when!).toISOString().slice(0, 19) } : {}),
    categories: await termIds(s, 'categories', a.categories),
    tags: await termIds(s, 'tags', a.tags),
    // Picked up by Yoast / Rank Math when our connector plugin registers these meta keys; ignored otherwise.
    meta: { _yoast_wpseo_title: a.metaTitle, _yoast_wpseo_metadesc: a.metaDescription, _yoast_wpseo_focuskw: a.focusKeyword, rank_math_title: a.metaTitle, rank_math_description: a.metaDescription, rank_math_focus_keyword: a.focusKeyword },
  }
  if (a.featuredImageUrl) body.featured_media = await uploadFeatured(s, a.featuredImageUrl, a.featuredImageAlt, a.slug).catch(() => undefined)
  const save = (b: Record<string, unknown>) => wp<{ id: number; link: string; status: string }>(s, a.wpPostId ? `posts/${a.wpPostId}` : 'posts', { method: 'POST', body: b })
  try {
    return await save(body)
  } catch (e) {
    // Sites without registered SEO meta reject unknown meta keys: retry without them.
    if (/meta/i.test(String((e as Error).message))) { delete body.meta; return save(body) }
    throw e
  }
}

export { seoChecks, type SeoCheck } from './core/seo.ts'
