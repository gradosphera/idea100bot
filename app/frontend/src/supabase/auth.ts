import type { AuthResponse } from './types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseProxyUrl = import.meta.env.VITE_SUPABASE_PROXY_URL || ''

const AUTH_TIMEOUT_MS = 60000
const AUTH_RETRY_DELAY_MS = 1000

/**
 * Forwards auth-miniapp request through the Cloudflare Worker proxy.
 * This is needed because MAX web app can't reach Supabase directly.
 */
async function proxyAuthFetch(endpoint: string, body: string, signal?: AbortSignal): Promise<Response> {
  if (!supabaseProxyUrl) {
    console.log('[auth] proxy: disabled (VITE_SUPABASE_PROXY_URL not set)')
    console.log('[auth] direct endpoint:', endpoint)
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal,
      })
      return res
    } catch (err: any) {
      console.error('[auth] direct fetch failed:', err?.message || String(err))
      throw err
    }
  }

  const proxyBaseUrl = supabaseProxyUrl.replace(/\/+$/, '')
  const proxyUrl = `${proxyBaseUrl}/api/supabase/proxy?table=__functions__/v1/auth-miniapp`

  console.log('[auth] proxy: enabled')
  console.log('[auth] proxy url:', proxyUrl)
  console.log('[auth] supabase endpoint:', endpoint)

  const headers = new Headers()
  headers.set('Content-Type', 'application/json')

  try {
    console.log('[auth] proxy fetch start...')
    const res = await fetch(proxyUrl, {
      method: 'POST',
      headers,
      body,
      signal,
    })
    console.log('[auth] proxy fetch ok, status:', res.status)
    return res
  } catch (err: any) {
    const msg = err?.message || ''
    console.error('[auth] proxy fetch error:', msg)
    console.error('[auth] error stack:', err?.stack)
    if (msg.includes('failed to fetch') || msg.includes('NetworkError') || msg.includes('network')) {
      console.warn('[auth] proxy failed, falling back to direct fetch')
      try {
        console.log('[auth] direct fetch start...')
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          signal,
        })
        console.log('[auth] direct fetch ok, status:', res.status)
        return res
      } catch (err2: any) {
        console.error('[auth] direct fetch also failed:', err2?.message || String(err2))
        throw err2
      }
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
  console.log('[auth] supabaseUrl:', supabaseUrl || '(empty)')
  console.log('[auth] proxyUrl:', supabaseProxyUrl || '(empty)')

  if (!supabaseUrl) {
    throw new Error('No auth endpoint configured (VITE_SUPABASE_URL required)')
  }

  const endpoint = `${supabaseUrl}/functions/v1/auth-miniapp`
  console.log('[auth] full endpoint:', endpoint)

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS)

  try {
    return await tryAuth(endpoint, initData, platform, controller.signal)
  } catch (error: any) {
    // Retry once on Android if aborted (common WebView issue)
    if (error?.name === 'AbortError' || error?.message?.includes('signal is aborted')) {
      console.warn('[auth] request aborted, retrying once...')
      const controller2 = new AbortController()
      const timeoutId2 = setTimeout(() => controller2.abort(), AUTH_TIMEOUT_MS)
      try {
        await new Promise(r => setTimeout(r, AUTH_RETRY_DELAY_MS))
        return await tryAuth(endpoint, initData, platform, controller2.signal)
      } finally {
        clearTimeout(timeoutId2)
      }
    }
    throw error
  } finally {
    clearTimeout(timeoutId)
  }
}
