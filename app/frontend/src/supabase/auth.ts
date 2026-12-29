import type { AuthResponse } from './types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseProxyUrl = import.meta.env.VITE_SUPABASE_PROXY_URL || ''

const AUTH_TIMEOUT_MS = 60000
const AUTH_RETRY_DELAY_MS = 1000

// Получаем addLog из window (устанавливается debugTerminal.ts)
function getAddLog() {
  return (window as any).__debugTerminal_addLog
}

interface FetchResult {
  ok: boolean
  status: number
  text: string
}

/**
 * Forwards auth-miniapp request through the Cloudflare Worker proxy.
 * This is needed because MAX web app can't reach Supabase directly.
 * Reads body immediately to avoid MAX WebView stream corruption.
 */
async function proxyAuthFetch(endpoint: string, body: string, signal?: AbortSignal): Promise<FetchResult> {
  const addLog = getAddLog()
  addLog?.('info', `[proxyAuthFetch] start`)
  addLog?.('info', `[proxyAuthFetch] supabaseUrl: ${supabaseUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] proxyUrl: ${supabaseProxyUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] endpoint: ${endpoint}`)

  async function doFetch(url: string, label: string): Promise<FetchResult> {
    addLog?.('info', `[proxyAuthFetch] ${label} fetch start...`)
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal,
      })
      // Read body IMMEDIATELY before stream can be corrupted
      let text: string
      try {
        text = await res.text()
        addLog?.('info', `[proxyAuthFetch] ${label} ok, status: ${res.status}, bodyLen: ${text.length}`)
      } catch (err: any) {
        addLog?.('error', `[proxyAuthFetch] ${label} text() failed: ${err?.message || String(err)}`)
        // Fallback: try blob
        try {
          const blob = await res.blob()
          text = await blob.text()
          addLog?.('info', `[proxyAuthFetch] ${label} blob ok, bodyLen: ${text.length}`)
        } catch (err2: any) {
          addLog?.('error', `[proxyAuthFetch] ${label} blob also failed: ${err2?.message || String(err2)}`)
          throw new Error(`Cannot read ${label} response body: ${err?.message || 'unknown'}`)
        }
      }
      return { ok: res.ok, status: res.status, text }
    } catch (err: any) {
      addLog?.('error', `[proxyAuthFetch] ${label} error: ${err?.message || String(err)}`)
      throw err
    }
  }

  if (!supabaseProxyUrl) {
    addLog?.('info', '[proxyAuthFetch] no proxy — direct fetch')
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
      addLog?.('warn', '[proxyAuthFetch] falling back to direct fetch')
      return doFetch(endpoint, 'direct')
    }
    throw err
  }
}

async function tryAuth(endpoint: string, initData: string, platform: 'telegram' | 'max', signal?: AbortSignal): Promise<AuthResponse> {
  const addLog = getAddLog()
  addLog?.('info', `[tryAuth] endpoint: ${endpoint}`)

  const body = JSON.stringify({ initData, platform })
  const { ok, status, text } = await proxyAuthFetch(endpoint, body, signal)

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
