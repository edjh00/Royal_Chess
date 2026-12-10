import { createClient } from '@supabase/supabase-js'

export const onlineServer = (import.meta.env.VITE_ONLINE_SERVER_URL || (import.meta.env.DEV ? 'http://127.0.0.1:3001' : '')).replace(/\/+$/, '')

export const onlineSignIn = import.meta.env.VITE_ONLINE_SIGN_IN === 'github' ? 'github' : 'email'

const authUrl = import.meta.env.VITE_SUPABASE_URL
const authKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const onlineAuth = authUrl && authKey ? createClient(authUrl, authKey, {
  auth: { detectSessionInUrl: true, flowType: onlineSignIn === 'github' ? 'pkce' : 'implicit' },
}) : null

export function onlineLink(code?: string) {
  const url = new URL(window.location.pathname, window.location.origin)
  url.searchParams.set(code ? 'sala' : 'online', code || '1')
  return url.href
}
