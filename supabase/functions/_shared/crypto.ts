// AES-256-GCM encryption for channel access tokens at rest.
// CHANNEL_TOKEN_KEY: base64-encoded 32-byte key, stored as an Edge Function secret.

const enc = new TextEncoder()
const dec = new TextDecoder()

async function key(): Promise<CryptoKey> {
  const raw = Deno.env.get('CHANNEL_TOKEN_KEY')
  if (!raw) throw new Error('CHANNEL_TOKEN_KEY secret is not set')
  const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)))

export async function encryptToken(plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), enc.encode(plain))
  return `v1:${b64(iv)}:${b64(cipher)}`
}

export async function decryptToken(stored: string): Promise<string> {
  const [v, ivB64, dataB64] = stored.split(':')
  if (v !== 'v1') throw new Error('Unknown token format')
  const iv = Uint8Array.from(atob(ivB64), (c) => c.charCodeAt(0))
  const data = Uint8Array.from(atob(dataB64), (c) => c.charCodeAt(0))
  return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await key(), data))
}
