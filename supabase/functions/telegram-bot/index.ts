// Telegram bot for the WordPress blog autopilot (verify_jwt off; Telegram's secret-token header is checked).
//   /link CODE        → links this chat to a WordPress site (code shown in Publisher → Blog → Autopilot)
//   blog: <topic>     → AI writes an article and replies with Publish / Skip buttons
//   button taps       → publish the article or leave it as a draft
// Secrets: TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET.

import { reportError } from '../_shared/monitoring.ts'
import { service } from '../_shared/serve.ts'

const BOT = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? ''
const SELF = `${Deno.env.get('SUPABASE_URL')}/functions/v1/wordpress`

const tg = (method: string, body: Record<string, unknown>) =>
  fetch(`https://api.telegram.org/bot${BOT}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => undefined)
const say = (chat: number | string, text: string, extra: Record<string, unknown> = {}) => tg('sendMessage', { chat_id: chat, text, ...extra })

const wordpress = async (body: Record<string, unknown>) => {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const r = await fetch(SELF, { method: 'POST', headers: { authorization: `Bearer ${key}`, apikey: key, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const j = await r.json()
  if (!r.ok || j.error) throw new Error(j.error ?? 'Request failed')
  return j
}

async function siteForChat(chat: number) {
  const { data } = await service.from('channels').select('*').eq('type', 'wordpress').eq('settings->>autopilot_telegram_chat', String(chat)).neq('status', 'disconnected')
  return data ?? []
}

async function handle(update: any) {
  if (update.callback_query) {
    const q = update.callback_query
    const chat = q.message?.chat?.id
    const [action, id] = String(q.data ?? '').split(':')
    await tg('answerCallbackQuery', { callback_query_id: q.id })
    const { data: post } = await service.from('blog_posts').select('*, channels!inner(settings)').eq('id', id).maybeSingle()
    if (!post || String((post as any).channels?.settings?.autopilot_telegram_chat) !== String(chat)) return say(chat, 'That article isn’t linked to this chat.')
    if (action === 'skip') return say(chat, `⏭ Skipped. “${post.title}” stays as a draft in Publisher → Blog.`)
    const live = await wordpress({ step: 'publish', workspaceId: post.workspace_id, id })
    return say(chat, `✅ Published: ${live.title}\n${live.url ?? ''}`)
  }

  const m = update.message
  if (!m?.text) return
  const chat = m.chat.id
  const text = String(m.text).trim()

  const link = text.match(/^\/(?:link|start)\s+([A-Z0-9]{6,12})$/i)
  if (link) {
    const code = link[1].toUpperCase()
    const { data: ch } = await service.from('channels').select('*').eq('type', 'wordpress').eq('settings->>autopilot_telegram_code', code).maybeSingle()
    if (!ch) return say(chat, 'That code isn’t valid or was already used. Create a new one in Publisher → Blog → Autopilot.')
    const settings = { ...ch.settings, autopilot_telegram_chat: String(chat) }
    delete (settings as any).autopilot_telegram_code
    await service.from('channels').update({ settings }).eq('id', ch.id)
    return say(chat, `🔗 Linked to ${ch.name}.\n\nSend “blog: your topic” to get an article written, e.g.\nblog: how to choose a solar battery in Sydney`)
  }

  const sites = await siteForChat(chat)
  if (!sites.length) return say(chat, 'Hi! To start, open AmarSocialChat → Publisher → Blog → Autopilot and send me the link code shown there, like:\n/link ABC12345')

  const req = text.match(/^\/?blog[:\s]+(.{3,300})$/i)
  if (req) {
    const site = sites[0]
    await say(chat, `✍️ Writing an article about “${req[1]}” for ${site.name}… (about 20 seconds)`)
    try {
      const post = await wordpress({ step: 'generate', workspaceId: site.workspace_id, channelId: site.id, topic: req[1], words: site.settings?.autopilot?.words ?? 1200, tone: site.settings?.autopilot?.tone })
      const preview = post.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500)
      return say(chat, `📝 ${post.title}\nSEO score: ${post.seo_score}/100\n\n${preview}…`, { reply_markup: { inline_keyboard: [[{ text: '✅ Publish', callback_data: `pub:${post.id}` }, { text: '⏭ Keep as draft', callback_data: `skip:${post.id}` }]] } })
    } catch (e) {
      return say(chat, `⚠️ ${e instanceof Error ? e.message : 'Couldn’t write the article.'}`)
    }
  }
  return say(chat, 'Send “blog: your topic” and I’ll write an article for your website.')
}

Deno.serve(async (req) => {
  if (!BOT) return new Response('Telegram bot not configured', { status: 503 })
  if (req.headers.get('x-telegram-bot-api-secret-token') !== Deno.env.get('TELEGRAM_WEBHOOK_SECRET')) return new Response('forbidden', { status: 403 })
  const update = await req.json().catch(() => null)
  if (update) {
    const work = handle(update).catch((e) => reportError('telegram-bot', e))
    ;(globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(work)
  }
  return new Response('ok')
})
