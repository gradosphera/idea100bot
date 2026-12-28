import type { AuthResponse } from './types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseProxyUrl = import.meta.env.VITE_SUPABASE_PROXY_URL || ''

const AUTH_TIMEOUT_MS = 60000

/**
 * Forwards auth-miniapp request through the Cloudflare Worker proxy.
 * This is needed because MAX web app can't reach Supabase directly.
 */
async function proxyAuthFetch(endpoint: string, body: string, signal?: AbortSignal): Promise<Response> {
  if (!supabaseProxyUrl) {
    return fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal })
  }

  const proxyBaseUrl = supabaseProxyUrl.replace(/\/+$/, '')
  const proxyUrl = `${proxyBaseUrl}/api/supabase/proxy?table=__functions__/v1/auth-miniapp`

  const headers = new Headers()
  headers.set('Content-Type', 'application/json')

  try {
    return await fetch(proxyUrl, {
      method: 'POST',
      headers,
      body,
      signal,
    })
  } catch (err: any) {
    // Android WebView may block proxy due to CORS/UA restrictions.
    // Fall back to direct fetch when proxy fails with a network error.
    const msg = err?.message || ''
    console.warn('[auth] proxy fetch failed:', msg)
    if (msg.includes('failed to fetch') || msg.includes('NetworkError') || msg.includes('network')) {
      console.warn('[auth] proxy failed, falling back to direct fetch')
      return fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal })
    }
    throw err
  }
}

async function tryAuth(endpoint: string, initData: string, platform: 'telegram' | 'max', signal?: AbortSignal): Promise<AuthResponse> {
  console.log('[auth] trying:', endpoint)

  const body = JSON.stringify({ initData, platform })
  const response = await proxyAuthFetch(endpoint, body, signal)

  const text = await response.text()
  console.log('[auth] status:', response.status, 'body:', text.substring(0, 500))

  if (!response.ok) {
    let error: { error: string; computed?: string; client?: string; dataCheckStr?: string; paramsCount?: number; firstParams?: any[] }
    try { error = JSON.parse(text) } catch { error = { error: `${response.status} ${text.substring(0, 200)}` } }
    const detail = error.computed ? `\ncomputed: ${error.computed}\nclient: ${error.client}\ndataCheckStr: ${error.dataCheckStr}\nparams: ${JSON.stringify(error.firstParams)}` : ''
    throw new Error(`[${endpoint}] ${error.error || 'Auth failed'}${detail}`)
  }

  const result: AuthResponse = JSON.parse(text)
  console.log('[auth] success, user_id:', result.user_id)
  return result
}

export async function postInit(
  initData: string,
  platform: 'telegram' | 'max',
): Promise<AuthResponse> {
  console.log('[auth] platform:', platform, 'initData.length:', initData.length)
  console.log('[auth] initData (first 200):', initData.substring(0, 200))
  console.log('[auth] initData (last 100):', initData.substring(initData.length - 100))
  console.log('[auth] initData hex (first 50 bytes):', [...new TextEncoder().encode(initData.substring(0, 50))].map(b => b.toString(16).padStart(2, '0')).join(' '))

  if (!supabaseUrl) {
    throw new Error('No auth endpoint configured (VITE_SUPABASE_URL required)')
  }

  const endpoint = `${supabaseUrl}/functions/v1/auth-miniapp`

  // Retry with timeout: Edge Function may be slow on first deploy
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS)

  try {
    return await tryAuth(endpoint, initData, platform, controller.signal)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.warn('[auth] first attempt failed:', msg)
    // One retry after a short delay
    await new Promise((r) => setTimeout(r, 3000))
    const controller2 = new AbortController()
    const timeoutId2 = setTimeout(() => controller2.abort(), AUTH_TIMEOUT_MS)
    try {
      return await tryAuth(endpoint, initData, platform, controller2.signal)
    } finally {
      clearTimeout(timeoutId2)
    }
  } finally {
    clearTimeout(timeoutId)
  }
}
