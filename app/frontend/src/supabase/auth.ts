import type { AuthResponse } from './types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseProxyUrl = import.meta.env.VITE_SUPABASE_PROXY_URL || ''

// Получаем addLog из window (устанавливается debugTerminal.ts)
function getAddLog() {
  return (window as any).__debugTerminal_addLog
}

/**
 * Forwards auth-miniapp request through the Cloudflare Worker proxy.
 * Uses fetch for cross-origin requests.
 */
async function proxyAuthFetch(endpoint: string, body: string): Promise<{ ok: boolean; status: number; text: string }> {
  const addLog = getAddLog()
  const anyWindow = window as any

  addLog?.('info', `[proxyAuthFetch] start`)
  addLog?.('info', `[proxyAuthFetch] supabaseUrl: ${supabaseUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] proxyUrl: ${supabaseProxyUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] endpoint: ${endpoint}`)

  // Log available MAX SDK methods
  addLog?.('info', `[proxyAuthFetch] window.WebApp keys: ${Object.keys(anyWindow.WebApp || {}).join(', ')}`)
  addLog?.('info', `[proxyAuthFetch] window.max: ${anyWindow.max ? 'exists' : 'undefined'}`)
  addLog?.('info', `[proxyAuthFetch] window.MaxSDK: ${anyWindow.MaxSDK ? 'exists' : 'undefined'}`)

  if (!supabaseProxyUrl) {
    addLog?.('info', '[proxyAuthFetch] no proxy — direct fetch')
    return doFetch(endpoint, body, 'direct')
  }

  const proxyBaseUrl = supabaseProxyUrl.replace(/\/+$/, '')
  const proxyUrl = `${proxyBaseUrl}/api/supabase/proxy?table=__functions__/v1/auth-miniapp`

  addLog?.('info', `[proxyAuthFetch] proxy enabled: ${proxyUrl}`)

  try {
    return await doFetch(proxyUrl, body, 'proxy')
  } catch (err: any) {
    const msg = err?.message || ''
    addLog?.('error', `[proxyAuthFetch] proxy error: ${msg}`)
    if (msg.includes('failed to fetch') || msg.includes('NetworkError') || msg.includes('network')) {
      addLog?.('warn', '[proxyAuthFetch] falling back to direct')
      return doFetch(endpoint, body, 'direct')
    }
    throw err
  }
}

async function doFetch(url: string, body: string, label: string): Promise<{ ok: boolean; status: number; text: string }> {
  const addLog = getAddLog()
  const anyWindow = window as any
  addLog?.('info', `[proxyAuthFetch] ${label} fetch start...`)

  // Try MAX SDK request API first
  const maxSdk = anyWindow.max || anyWindow.MaxSDK
  if (maxSdk) {
    addLog?.('info', `[proxyAuthFetch] ${label} MAX SDK found, keys: ${Object.keys(maxSdk).join(', ')}`)

    // Try maxSdk.http, maxSdk.request, maxSdk.network, etc.
    for (const key of ['http', 'request', 'network', 'ajax', 'fetch']) {
      if (maxSdk[key]) {
        addLog?.('info', `[proxyAuthFetch] ${label} trying maxSdk.${key}...`)
        try {
          const result = await maxSdk[key](url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })
          const text = typeof result === 'string' ? result : JSON.stringify(result)
          addLog?.('info', `[proxyAuthFetch] ${label} maxSdk.${key} ok, bodyLen: ${text.length}`)
          return { ok: (result as any).ok || result?.status === 200, status: (result as any).status || 200, text }
        } catch (err: any) {
          addLog?.('warn', `[proxyAuthFetch] ${label} maxSdk.${key} failed: ${err?.message || String(err)}`)
        }
      }
    }
  }

  // Fallback to fetch
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    credentials: 'omit',
    mode: 'cors',
    cache: 'no-store',
  })
  addLog?.('info', `[proxyAuthFetch] ${label} fetch status: ${res.status}`)

  let text: string
  try {
    const json = await res.json()
    text = JSON.stringify(json)
    addLog?.('info', `[proxyAuthFetch] ${label} json() ok, bodyLen: ${text.length}`)
  } catch (err: any) {
    addLog?.('error', `[proxyAuthFetch] ${label} json() failed: ${err?.message || String(err)}`)
    try {
      text = await res.text()
      addLog?.('info', `[proxyAuthFetch] ${label} text() ok, bodyLen: ${text.length}`)
    } catch (err2: any) {
      addLog?.('error', `[proxyAuthFetch] ${label} text() failed: ${err2?.message || String(err2)}`)
      throw new Error(`Cannot read ${label} response body: ${err?.message || 'unknown'}`)
    }
  }

  return { ok: res.ok, status: res.status, text }
}

async function tryAuth(endpoint: string, initData: string, platform: 'telegram' | 'max'): Promise<AuthResponse> {
  const addLog = getAddLog()
  addLog?.('info', `[tryAuth] endpoint: ${endpoint}`)

  const body = JSON.stringify({ initData, platform })
  const { ok, status, text } = await proxyAuthFetch(endpoint, body)

  addLog?.('info', `[tryAuth] status: ${status}, body (first 500): ${text.substring(0, 500)}`)

  if (!ok) {
    let error: { error: string; computed?: string; client?: string; dataCheckStr?: string; paramsCount?: number; firstParams?: any[] }
    try { error = JSON.parse(text) } catch { error = { error: `${status} ${text.substring(0, 200)}` } }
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

  try {
    return await tryAuth(endpoint, initData, platform)
  } catch (error: any) {
    if (error?.message?.includes('network') || error?.message?.includes('timeout')) {
      addLog?.('warn', '[postInit] network error, retrying once...')
      await new Promise(r => setTimeout(r, 1000))
      return await tryAuth(endpoint, initData, platform)
    }
    throw error
  }
}
