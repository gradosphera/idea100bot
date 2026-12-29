import type { AuthResponse } from './types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseProxyUrl = import.meta.env.VITE_SUPABASE_PROXY_URL || ''

const AUTH_TIMEOUT_MS = 60000
const AUTH_RETRY_DELAY_MS = 1000

// Получаем addLog из window (устанавливается debugTerminal.ts)
function getAddLog() {
  return (window as any).__debugTerminal_addLog
}

/**
 * Forwards auth-miniapp request through the Cloudflare Worker proxy.
 * This is needed because MAX web app can't reach Supabase directly.
 */
async function proxyAuthFetch(endpoint: string, body: string, signal?: AbortSignal): Promise<Response> {
  const addLog = getAddLog()
  addLog?.('info', `[proxyAuthFetch] start`)
  addLog?.('info', `[proxyAuthFetch] supabaseUrl: ${supabaseUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] proxyUrl: ${supabaseProxyUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] endpoint: ${endpoint}`)

  if (!supabaseProxyUrl) {
    addLog?.('info', '[proxyAuthFetch] no proxy — direct fetch')
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal,
      })
      addLog?.('info', `[proxyAuthFetch] direct ok, status: ${res.status}`)
      return res
    } catch (err: any) {
      addLog?.('error', `[proxyAuthFetch] direct fetch error: ${err?.message || String(err)}`)
      throw err
    }
  }

  const proxyBaseUrl = supabaseProxyUrl.replace(/\/+$/, '')
  const proxyUrl = `${proxyBaseUrl}/api/supabase/proxy?table=__functions__/v1/auth-miniapp`

  addLog?.('info', `[proxyAuthFetch] proxy enabled: ${proxyUrl}`)

  const headers = new Headers()
  headers.set('Content-Type', 'application/json')

  try {
    addLog?.('info', '[proxyAuthFetch] fetching via proxy...')
    const res = await fetch(proxyUrl, {
      method: 'POST',
      headers,
      body,
      signal,
    })
    addLog?.('info', `[proxyAuthFetch] proxy ok, status: ${res.status}`)
    return res
  } catch (err: any) {
    const msg = err?.message || ''
    addLog?.('error', `[proxyAuthFetch] proxy error: ${msg}`)
    if (msg.includes('failed to fetch') || msg.includes('NetworkError') || msg.includes('network')) {
      addLog?.('warn', '[proxyAuthFetch] falling back to direct fetch')
      try {
        addLog?.('info', '[proxyAuthFetch] direct fetch start...')
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          signal,
        })
        addLog?.('info', `[proxyAuthFetch] direct ok, status: ${res.status}`)
        return res
      } catch (err2: any) {
        addLog?.('error', `[proxyAuthFetch] direct also failed: ${err2?.message || String(err2)}`)
        throw err2
      }
    }
    throw err
  }
}

async function tryAuth(endpoint: string, initData: string, platform: 'telegram' | 'max', signal?: AbortSignal): Promise<AuthResponse> {
  const addLog = getAddLog()
  addLog?.('info', `[tryAuth] endpoint: ${endpoint}`)

  const body = JSON.stringify({ initData, platform })
  const response = await proxyAuthFetch(endpoint, body, signal)

  addLog?.('info', `[tryAuth] response ok: ${response.ok}, status: ${response.status}`)
  addLog?.('info', `[tryAuth] response headers: ${[...response.headers.entries()].map(([k,v]) => `${k}=${v}`).join('; ')}`)

  // MAX WebView may block response.text() — try alternative methods
  let text: string
  try {
    text = await response.text()
    addLog?.('info', `[tryAuth] response.text() ok, length: ${text.length}`)
  } catch (err: any) {
    addLog?.('error', `[tryAuth] response.text() failed: ${err?.message || String(err)}`)
    // Try arrayBuffer
    try {
      const buf = await response.arrayBuffer()
      text = new TextDecoder().decode(buf)
      addLog?.('info', `[tryAuth] arrayBuffer ok, length: ${text.length}`)
    } catch (err2: any) {
      addLog?.('error', `[tryAuth] arrayBuffer also failed: ${err2?.message || String(err2)}`)
      throw new Error(`Failed to read response body: ${err?.message || 'unknown'}`)
    }
  }

  addLog?.('info', `[tryAuth] body (first 500): ${text.substring(0, 500)}`)

  if (!response.ok) {
    let error: { error: string; computed?: string; client?: string; dataCheckStr?: string; paramsCount?: number; firstParams?: any[] }
    try { error = JSON.parse(text) } catch { error = { error: `${response.status} ${text.substring(0, 200)}` } }
    const detail = error.computed ? `\ncomputed: ${error.computed}\nclient: ${error.client}\ndataCheckStr: ${error.dataCheckStr}\nparams: ${JSON.stringify(error.firstParams)}` : ''
    throw new Error(`[${endpoint}] ${error.error || 'Auth failed'}${detail}`)
  }

  const result: AuthResponse = JSON.parse(text)
  addLog?.('step', `[tryAuth] success, user_id: ${result.user_id}`)
  return result
}

export async function postInit(
  initData: string,
  platform: 'telegram' | 'max',
): Promise<AuthResponse> {
  const addLog = getAddLog()
  addLog?.('info', `[postInit] platform: ${platform}, initDataLen: ${initData.length}`)
  addLog?.('info', `[postInit] supabaseUrl: ${supabaseUrl || '(empty)'}`)
  addLog?.('info', `[postInit] proxyUrl: ${supabaseProxyUrl || '(empty)'}`)

  if (!supabaseUrl) {
    addLog?.('error', '[postInit] No auth endpoint configured')
    throw new Error('No auth endpoint configured (VITE_SUPABASE_URL required)')
  }

  const endpoint = `${supabaseUrl}/functions/v1/auth-miniapp`
  addLog?.('info', `[postInit] full endpoint: ${endpoint}`)

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS)

  try {
    return await tryAuth(endpoint, initData, platform, controller.signal)
  } catch (error: any) {
    // Retry once on Android if aborted (common WebView issue)
    if (error?.name === 'AbortError' || error?.message?.includes('signal is aborted')) {
      addLog?.('warn', '[postInit] request aborted, retrying once...')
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
