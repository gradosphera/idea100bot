import type { AuthResponse } from './types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseProxyUrl = import.meta.env.VITE_SUPABASE_PROXY_URL || ''

// Получаем addLog из window (устанавливается debugTerminal.ts)
function getAddLog() {
  return (window as any).__debugTerminal_addLog
}

/**
 * Выполняет POST-запрос через MAX SDK API (если доступен).
 * MAX WebView блокирует fetch/XHR к сторонним доменам.
 * MAX SDK имеет встроенный HTTP клиент.
 */
async function maxHttpFetch(url: string, body: string): Promise<{ ok: boolean; status: number; text: string }> {
  const addLog = getAddLog()
  addLog?.('info', '[maxHttp] trying MAX SDK API...')

  // MAX SDK API: window.max.http.post или window.MaxSDK.httpRequest
  // Пробуем несколько вариантов
  const maxSdk = (window as any).max || (window as any).MaxSDK || (window as any).WebApp

  // Вариант 1: window.max.http.post
  if (maxSdk?.http?.post) {
    addLog?.('info', '[maxHttp] using window.max.http.post')
    const result = await maxSdk.http.post(url, {
      headers: { 'Content-Type': 'application/json' },
      body,
    })
    addLog?.('info', `[maxHttp] result: ok=${result.ok}, status=${result.status}, bodyLen=${(result.text || '').length}`)
    return { ok: result.ok, status: result.status, text: result.text || '' }
  }

  // Вариант 2: window.max.request
  if (maxSdk?.request) {
    addLog?.('info', '[maxHttp] using window.max.request')
    const result = await maxSdk.request({
      url,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    })
    addLog?.('info', `[maxHttp] result: ok=${result.ok}, status=${result.status}, bodyLen=${(result.text || '').length}`)
    return { ok: result.ok, status: result.status, text: result.text || '' }
  }

  addLog?.('error', '[maxHttp] no MAX SDK HTTP API found')
  throw new Error('MAX SDK HTTP API not available')
}

/**
 * Forwards auth-miniapp request through the Cloudflare Worker proxy.
 * Tries MAX SDK HTTP API first (for MAX WebView compatibility),
 * falls back to fetch for other platforms.
 */
async function proxyAuthFetch(endpoint: string, body: string): Promise<{ ok: boolean; status: number; text: string }> {
  const addLog = getAddLog()
  addLog?.('info', `[proxyAuthFetch] start`)
  addLog?.('info', `[proxyAuthFetch] supabaseUrl: ${supabaseUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] proxyUrl: ${supabaseProxyUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] endpoint: ${endpoint}`)

  async function doFetch(url: string, label: string): Promise<{ ok: boolean; status: number; text: string }> {
    addLog?.('info', `[proxyAuthFetch] ${label} fetch start...`)

    // Try MAX SDK HTTP API first (MAX WebView blocks fetch/XHR)
    const anyWindow = window as any
    if (anyWindow.max || anyWindow.MaxSDK) {
      try {
        return await maxHttpFetch(url, body)
      } catch (err: any) {
        addLog?.('warn', `[proxyAuthFetch] ${label} MAX SDK failed: ${err?.message || String(err)}, falling back to fetch`)
      }
    }

    // Fallback to fetch (works in Telegram/regular browsers)
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      credentials: 'omit',
      mode: 'cors',
      cache: 'no-store',
    })
    addLog?.('info', `[proxyAuthFetch] ${label} response status: ${res.status}`)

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

  if (!supabaseProxyUrl) {
    addLog?.('info', '[proxyAuthFetch] no proxy — direct')
    return doFetch(endpoint, 'direct')
  }

  const proxyBaseUrl = supabaseProxyUrl.replace(/\/+$/, '')
  const proxyUrl = `${proxyBaseUrl}/api/supabase/proxy?table=__functions__/v1/auth-miniapp`

  addLog?.('info', `[proxyAuthFetch] proxy enabled: ${proxyUrl}`)

  try {
    return await doFetch(proxyUrl, 'proxy')
  } catch (err: any) {
    const msg = err?.message || ''
    addLog?.('error', `[proxyAuthFetch] proxy error: ${msg}`)
    if (msg.includes('failed to fetch') || msg.includes('NetworkError') || msg.includes('network')) {
      addLog?.('warn', '[proxyAuthFetch] falling back to direct')
      return doFetch(endpoint, 'direct')
    }
    throw err
  }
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
    // Retry once on Android if network error
    if (error?.message?.includes('network') || error?.message?.includes('timeout')) {
      addLog?.('warn', '[postInit] network error, retrying once...')
      await new Promise(r => setTimeout(r, 1000))
      return await tryAuth(endpoint, initData, platform)
    }
    throw error
  }
}
