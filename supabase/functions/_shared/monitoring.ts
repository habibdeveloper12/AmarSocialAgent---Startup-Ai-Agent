// Minimal Sentry reporter for Edge Functions: posts an error event straight to Sentry's envelope API.
// No SDK, so it can't slow cold starts or break a deploy. Active only when SENTRY_DSN is set.

const DSN = Deno.env.get('SENTRY_DSN')
const ENV = Deno.env.get('APP_ENV') ?? 'production'
const parsed = DSN ? DSN.match(/^https:\/\/([^@]+)@([^/]+)\/(\d+)$/) : null

/** Expected, user-facing errors (validation, permissions, "coming soon") that shouldn't page anyone. */
const EXPECTED = /coming soon|is required|needs the .* role|Not signed in|Sign in first|already has|Enter your/i

export function reportError(fn: string, error: unknown, extra: Record<string, unknown> = {}) {
  if (!parsed) return
  const err = error instanceof Error ? error : new Error(String(error))
  if (EXPECTED.test(err.message)) return
  const [, key, host, projectId] = parsed
  const eventId = crypto.randomUUID().replace(/-/g, '')
  const event = {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: 'javascript',
    level: 'error',
    environment: ENV,
    server_name: `edge:${fn}`,
    transaction: fn,
    tags: { function: fn, ...(extra.workspaceId ? { workspace_id: String(extra.workspaceId) } : {}) },
    exception: { values: [{ type: err.name, value: err.message }] },
    extra: { stack: err.stack, ...extra },
  }
  const body = `${JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() })}\n${JSON.stringify({ type: 'event' })}\n${JSON.stringify(event)}`
  const send = fetch(`https://${host}/api/${projectId}/envelope/`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-sentry-envelope', 'x-sentry-auth': `Sentry sentry_version=7, sentry_key=${key}, sentry_client=amarsocialchat-edge/1.0` },
    body,
  }).catch(() => undefined)
  ;(globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(send)
}
