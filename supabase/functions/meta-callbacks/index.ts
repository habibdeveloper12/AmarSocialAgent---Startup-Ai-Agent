// Meta platform callbacks (public; verify_jwt off). Both carry a signed_request verified with the app secret.
//   POST ?type=deauthorize    — a user removed the app: disconnect their channels and delete the tokens.
//   POST ?type=data-deletion  — a user asked for their data to be deleted: same, plus remove the data we
//                               imported from those channels. Returns { url, confirmation_code } as Meta requires.

import { parseSignedRequest } from '../_shared/meta.ts'
import { reportError } from '../_shared/monitoring.ts'
import { json, service } from '../_shared/serve.ts'

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url)
    const type = url.searchParams.get('type')
    const form = new URLSearchParams(await req.text())
    const payload = await parseSignedRequest(form.get('signed_request') ?? '')
    if (!payload?.user_id) return json({ error: 'Invalid signed_request' }, 400)

    const { data: channels } = await service.from('channels').select('id, workspace_id, name, type').eq('settings->>meta_user_id', String(payload.user_id))
    const ids = (channels ?? []).map((c) => c.id)
    if (ids.length) {
      await service.from('channel_secrets').delete().in('channel_id', ids)
      await service.from('channels').update({ status: 'disconnected', error_message: 'Access was removed on Facebook.' }).in('id', ids)
      if (type === 'data-deletion') {
        // Conversations (with their messages) and comments that came from these channels.
        await service.from('conversations').delete().in('channel_id', ids)
        await service.from('comments').delete().in('channel_id', ids)
      }
      for (const c of channels ?? []) {
        await service.from('audit_logs').insert({ workspace_id: c.workspace_id, actor_id: null, actor_name: 'Meta', action: type === 'data-deletion' ? 'channel.data_deleted' : 'channel.deauthorized', target: `${c.type}: ${c.name}`, meta: {}, ip: null })
      }
    }

    if (type === 'data-deletion') {
      const code = crypto.randomUUID().slice(0, 13).replace(/-/g, '').toUpperCase()
      const appUrl = Deno.env.get('APP_URL') ?? 'https://app.eoncodigital.com'
      return json({ url: `${appUrl}/data-deletion?code=${code}`, confirmation_code: code })
    }
    return json({ ok: true })
  } catch (e) {
    reportError('meta-callbacks', e)
    return json({ error: 'Callback failed' }, 400)
  }
})
