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
 * Выполняет POST-запрос через XMLHttpRequest.
 * MAX WebView corrupts response stream в fetch — XHR работает стабильно.
 */
function xhrRequest(url: string, body: string, timeoutMs: number): Promise<{ ok: boolean; status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const addLog = getAddLog()
    addLog?.('info', `[xhr] start: ${url}`)

    const xhr = new XMLHttpRequest()
    xhr.open('POST', url, true)
    xhr.setRequestHeader('Content-Type', 'application/json')
    xhr.timeout = timeoutMs

    xhr.onreadystatechange = function () {
      if (xhr.readyState === 4) {
        addLog?.('info', `[xhr] readyState=4, status: ${xhr.status}`)
        addLog?.('info', `[xhr] response: ${xhr.responseText.substring(0, 500)}`)
        resolve({
          ok: xhr.status >= 200 && xhr.status < 300,
          status: xhr.status,
          text: xhr.responseText,
        })
      }
    }

    xhr.ontimeout = function () {
      addLog?.('error', `[xhr] timeout after ${timeoutMs}ms`)
      reject(new Error(`XHR timeout after ${timeoutMs}ms`))
    }

    xhr.onerror = function (err) {
      addLog?.('error', `[xhr] network error: ${JSON.stringify(err)}`)
      reject(new Error('XHR network error'))
    }

    xhr.send(body)
  })
}

/**
 * Forwards auth-miniapp request through the Cloudflare Worker proxy.
 * This is needed because MAX web app can't reach Supabase directly.
 */
async function proxyAuthFetch(endpoint: string, body: string): Promise<{ ok: boolean; status: number; text: string }> {
  const addLog = getAddLog()
  addLog?.('info', `[proxyAuthFetch] start`)
  addLog?.('info', `[proxyAuthFetch] supabaseUrl: ${supabaseUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] proxyUrl: ${supabaseProxyUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] endpoint: ${endpoint}`)

  if (!supabaseProxyUrl) {
    addLog?.('info', '[proxyAuthFetch] no proxy — direct fetch')
    return xhrRequest(endpoint, body, AUTH_TIMEOUT_MS)
  }

  const proxyBaseUrl = supabaseProxyUrl.replace(/\/+$/, '')
  const proxyUrl = `${proxyBaseUrl}/api/supabase/proxy?table=__functions__/v1/auth-miniapp`

  addLog?.('info', `[proxyAuthFetch] proxy enabled: ${proxyUrl}`)

  try {
    return await xhrRequest(proxyUrl, body, AUTH_TIMEOUT_MS)
  } catch (err: any) {
    const msg = err?.message || ''
    addLog?.('error', `[proxyAuthFetch] proxy error: ${msg}`)
    if (msg.includes('failed to fetch') || msg.includes('NetworkError') || msg.includes('network')) {
      addLog?.('warn', '[proxyAuthFetch] falling back to direct')
      return xhrRequest(endpoint, body, AUTH_TIMEOUT_MS)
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
      await new Promise(r => setTimeout(r, AUTH_RETRY_DELAY_MS))
      return await tryAuth(endpoint, initData, platform)
    }
    throw error
  }
}
