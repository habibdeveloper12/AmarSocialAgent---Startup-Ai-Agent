// Facebook Login for Business redirect flow for connecting Facebook Pages and Instagram accounts.
import { DATA_MODE } from '@/data/backend'

const APP_ID = import.meta.env.VITE_META_APP_ID as string | undefined
const CONFIG_ID = import.meta.env.VITE_META_CONFIG_ID as string | undefined
const GRAPH_VERSION = 'v26.0'
const STATE_KEY = 'asc-meta-oauth'

/** Real Meta connection is available (hosted backend + app configured). */
export const META_ENABLED = DATA_MODE === 'supabase' && !!APP_ID
export const isMetaChannel = (t: string): t is 'facebook' | 'instagram' => t === 'facebook' || t === 'instagram'

// Used only when no Login for Business configuration id is set.
const SCOPES = [
  'pages_show_list', 'pages_manage_metadata', 'pages_messaging', 'pages_read_engagement', 'pages_read_user_content',
  'pages_manage_engagement', 'pages_manage_posts', 'read_insights', 'business_management',
  'instagram_basic', 'instagram_manage_messages', 'instagram_manage_comments', 'instagram_content_publish', 'instagram_manage_insights',
]

export const metaRedirectUri = () => `${location.origin}/channels/callback`

export interface MetaOAuthState {
  nonce: string
  workspaceId: string
  channelType: 'facebook' | 'instagram'
  channelId?: string
}

export function startMetaLogin(s: Omit<MetaOAuthState, 'nonce'>) {
  const state: MetaOAuthState = { ...s, nonce: crypto.randomUUID() }
  sessionStorage.setItem(STATE_KEY, JSON.stringify(state))
  const q = new URLSearchParams({ client_id: APP_ID!, redirect_uri: metaRedirectUri(), state: state.nonce, response_type: 'code' })
  if (CONFIG_ID) q.set('config_id', CONFIG_ID)
  else q.set('scope', SCOPES.join(','))
  location.assign(`https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?${q}`)
}

/** Returns the saved state if it matches the one Facebook sent back (protects against forged callbacks). */
export function takeMetaState(nonce: string | null): MetaOAuthState | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STATE_KEY) ?? 'null') as MetaOAuthState | null
    return saved && nonce && saved.nonce === nonce ? saved : null
  } catch {
    return null
  }
}

export const clearMetaState = () => sessionStorage.removeItem(STATE_KEY)
