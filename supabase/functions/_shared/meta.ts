// Meta Graph API client (Facebook Pages, Messenger, Instagram via Facebook Login). Deno only.
// Secrets: META_APP_ID, META_APP_SECRET, optional META_GRAPH_VERSION.

export const GRAPH_VERSION = Deno.env.get('META_GRAPH_VERSION') ?? 'v26.0'
const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`
const APP_ID = Deno.env.get('META_APP_ID') ?? ''
const APP_SECRET = Deno.env.get('META_APP_SECRET') ?? ''

export const metaConfigured = () => !!(APP_ID && APP_SECRET)

export class MetaError extends Error {
  constructor(message: string, readonly code?: number, readonly status?: number) {
    super(message)
  }
  /** Token revoked/expired or permission removed: the channel needs reconnecting. */
  get isAuth() {
    return this.code === 190 || this.code === 102 || this.code === 10 || (this.code !== undefined && this.code >= 200 && this.code < 300)
  }
  get retryable() {
    return (this.status ?? 0) >= 500 || this.code === 1 || this.code === 2 || this.code === 4 || this.code === 17 || this.code === 32 || this.code === 613
  }
}

/** appsecret_proof ties every call to our app secret, so a leaked token alone can't be used elsewhere. */
async function proof(token: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(APP_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(token))
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function graph<T = any>(path: string, opts: { token: string; method?: 'GET' | 'POST' | 'DELETE'; params?: Record<string, string>; body?: unknown } ): Promise<T> {
  const url = new URL(path.startsWith('http') ? path : `${GRAPH}/${path.replace(/^\//, '')}`)
  for (const [k, v] of Object.entries(opts.params ?? {})) url.searchParams.set(k, v)
  url.searchParams.set('access_token', opts.token)
  if (APP_SECRET) url.searchParams.set('appsecret_proof', await proof(opts.token))
  const res = await fetch(url, {
    method: opts.method ?? 'GET',
    headers: opts.body ? { 'content-type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok || json.error) {
    const e = json.error ?? {}
    throw new MetaError(e.error_user_msg || e.message || `Meta API error ${res.status}`, e.code, res.status)
  }
  return json as T
}

// ── OAuth ────────────────────────────────────────────────────────────────

/** Exchanges the login code for a long-lived (≈60 day) user token. Page tokens derived from it don't expire. */
export async function exchangeCode(code: string, redirectUri: string): Promise<string> {
  const qs = new URLSearchParams({ client_id: APP_ID, client_secret: APP_SECRET, redirect_uri: redirectUri, code })
  const short = await fetch(`${GRAPH}/oauth/access_token?${qs}`).then((r) => r.json())
  if (short.error) throw new MetaError(short.error.message ?? 'Facebook login failed', short.error.code)
  const qs2 = new URLSearchParams({ grant_type: 'fb_exchange_token', client_id: APP_ID, client_secret: APP_SECRET, fb_exchange_token: short.access_token })
  const long = await fetch(`${GRAPH}/oauth/access_token?${qs2}`).then((r) => r.json())
  return long.access_token ?? short.access_token
}

export interface MetaPage {
  id: string
  name: string
  access_token: string
  picture: string | null
  followers: number
  username: string | null
  instagram: { id: string; username: string; name: string; picture: string | null; followers: number } | null
}

/** Pages the user granted, each with its linked Instagram professional account. */
export async function listPages(userToken: string): Promise<MetaPage[]> {
  const out: MetaPage[] = []
  let next: string | null = 'me/accounts'
  const params = { fields: 'id,name,username,access_token,fan_count,followers_count,picture{url},instagram_business_account{id,username,name,profile_picture_url,followers_count}', limit: '100' }
  while (next && out.length < 500) {
    const page: any = await graph(next, { token: userToken, params: next === 'me/accounts' ? params : {} })
    for (const p of page.data ?? []) {
      const ig = p.instagram_business_account
      out.push({
        id: p.id, name: p.name, access_token: p.access_token, username: p.username ?? null,
        picture: p.picture?.data?.url ?? null, followers: p.followers_count ?? p.fan_count ?? 0,
        instagram: ig ? { id: ig.id, username: ig.username, name: ig.name ?? ig.username, picture: ig.profile_picture_url ?? null, followers: ig.followers_count ?? 0 } : null,
      })
    }
    next = page.paging?.next ?? null
  }
  return out
}

/** Subscribes our app to a Page's webhooks (messages, comments, feed). Also carries Instagram DMs. */
export async function subscribePage(pageId: string, pageToken: string) {
  await graph(`${pageId}/subscribed_apps`, {
    token: pageToken, method: 'POST',
    params: { subscribed_fields: 'messages,messaging_postbacks,message_echoes,feed' },
  })
}

export async function unsubscribePage(pageId: string, pageToken: string) {
  await graph(`${pageId}/subscribed_apps`, { token: pageToken, method: 'DELETE' }).catch(() => undefined)
}

// ── Messaging ────────────────────────────────────────────────────────────

/** Sends a DM through the Messenger Platform. Instagram DMs use the same endpoint with the Page token. */
export async function sendDm(pageToken: string, recipientId: string, text: string, attachments: { type: string; url: string }[] = []) {
  let lastId: string | undefined
  for (const a of attachments) {
    const type = a.type === 'image' ? 'image' : a.type === 'video' ? 'video' : a.type === 'audio' ? 'audio' : 'file'
    const r: any = await graph('me/messages', { token: pageToken, method: 'POST', body: { recipient: { id: recipientId }, messaging_type: 'RESPONSE', message: { attachment: { type, payload: { url: a.url, is_reusable: true } } } } })
    lastId = r.message_id
  }
  if (text.trim()) {
    const r: any = await graph('me/messages', { token: pageToken, method: 'POST', body: { recipient: { id: recipientId }, messaging_type: 'RESPONSE', message: { text: text.slice(0, 2000) } } })
    lastId = r.message_id
  }
  return lastId
}

/** Name/avatar of the person who messaged (webhooks only carry their id). */
export async function getSenderProfile(platform: 'facebook' | 'instagram', userId: string, pageToken: string) {
  try {
    if (platform === 'instagram') {
      const p: any = await graph(userId, { token: pageToken, params: { fields: 'name,username,profile_pic' } })
      return { name: p.name || p.username || 'Instagram user', handle: p.username ? `@${p.username}` : '', avatar: p.profile_pic ?? null }
    }
    const p: any = await graph(userId, { token: pageToken, params: { fields: 'first_name,last_name,profile_pic' } })
    return { name: [p.first_name, p.last_name].filter(Boolean).join(' ') || 'Facebook user', handle: '', avatar: p.profile_pic ?? null }
  } catch {
    return null
  }
}

// ── Comments ─────────────────────────────────────────────────────────────

export async function replyToComment(platform: 'facebook' | 'instagram', commentId: string, text: string, pageToken: string) {
  const r: any = await graph(platform === 'instagram' ? `${commentId}/replies` : `${commentId}/comments`, { token: pageToken, method: 'POST', params: { message: text } })
  return r.id as string
}

export async function moderateComment(platform: 'facebook' | 'instagram', commentId: string, action: 'hide' | 'unhide' | 'delete' | 'like' | 'unlike', pageToken: string) {
  if (action === 'delete') return graph(commentId, { token: pageToken, method: 'DELETE' })
  if (action === 'hide' || action === 'unhide') {
    const hidden = String(action === 'hide')
    return graph(commentId, { token: pageToken, method: 'POST', params: platform === 'instagram' ? { hide: hidden } : { is_hidden: hidden } })
  }
  if (platform === 'instagram') return { success: true } // Instagram has no API for liking comments
  return graph(`${commentId}/likes`, { token: pageToken, method: action === 'like' ? 'POST' : 'DELETE' })
}

// ── Publishing ───────────────────────────────────────────────────────────

export async function publishToPage(pageId: string, pageToken: string, message: string, mediaUrls: string[]) {
  if (mediaUrls.length === 1) {
    const isVideo = /\.(mp4|mov|webm)(\?|$)/i.test(mediaUrls[0])
    const r: any = await graph(isVideo ? `${pageId}/videos` : `${pageId}/photos`, { token: pageToken, method: 'POST', params: isVideo ? { file_url: mediaUrls[0], description: message } : { url: mediaUrls[0], caption: message } })
    return (r.post_id ?? r.id) as string
  }
  if (mediaUrls.length > 1) {
    // Multi-photo post: upload unpublished photos, then attach them to one feed post.
    const ids: string[] = []
    for (const url of mediaUrls.slice(0, 10)) ids.push((await graph<any>(`${pageId}/photos`, { token: pageToken, method: 'POST', params: { url, published: 'false' } })).id)
    const r: any = await graph(`${pageId}/feed`, { token: pageToken, method: 'POST', body: { message, attached_media: ids.map((id) => ({ media_fbid: id })) } })
    return r.id as string
  }
  const r: any = await graph(`${pageId}/feed`, { token: pageToken, method: 'POST', params: { message } })
  return r.id as string
}

/** Instagram requires media: creates a container (or carousel), waits until it's processed, then publishes. */
export async function publishToInstagram(igId: string, pageToken: string, caption: string, mediaUrls: string[]) {
  if (!mediaUrls.length) throw new MetaError('Instagram posts need at least one image or video.')
  const container = async (url: string, carouselItem = false) => {
    const isVideo = /\.(mp4|mov)(\?|$)/i.test(url)
    const params: Record<string, string> = isVideo ? { media_type: carouselItem ? 'VIDEO' : 'REELS', video_url: url } : { image_url: url }
    if (carouselItem) params.is_carousel_item = 'true'
    else params.caption = caption
    return (await graph<any>(`${igId}/media`, { token: pageToken, method: 'POST', params })).id as string
  }
  let creationId: string
  if (mediaUrls.length === 1) creationId = await container(mediaUrls[0])
  else {
    const children = []
    for (const url of mediaUrls.slice(0, 10)) children.push(await container(url, true))
    creationId = (await graph<any>(`${igId}/media`, { token: pageToken, method: 'POST', params: { media_type: 'CAROUSEL', children: children.join(','), caption } })).id
  }
  for (let i = 0; i < 20; i++) {
    const s: any = await graph(creationId, { token: pageToken, params: { fields: 'status_code' } })
    if (s.status_code === 'FINISHED') break
    if (s.status_code === 'ERROR') throw new MetaError('Instagram could not process the media. Check the image or video format.')
    await new Promise((r) => setTimeout(r, 3000))
  }
  const r: any = await graph(`${igId}/media_publish`, { token: pageToken, method: 'POST', params: { creation_id: creationId } })
  return r.id as string
}
