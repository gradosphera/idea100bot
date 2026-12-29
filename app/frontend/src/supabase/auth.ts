import type { AuthResponse } from './types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseProxyUrl = import.meta.env.VITE_SUPABASE_PROXY_URL || ''

function getAddLog() {
  return (window as any).__debugTerminal_addLog
}

/**
 * Выполняет POST-запрос через XMLHttpRequest.
 * MAX WebView блокирует fetch/XHR к сторонним доменам, но XHR с
 * правильными настройками может работать.
 */
function xhrRequest(
  url: string,
  body: string,
  timeoutMs: number,
  label: string,
): Promise<{ ok: boolean; status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const addLog = getAddLog()
    addLog?.('info', `[xhr] ${label} start: ${url}`)

    const xhr = new XMLHttpRequest()

    xhr.open('POST', url, true)
    xhr.setRequestHeader('Content-Type', 'application/json')
    xhr.timeout = timeoutMs

    xhr.onreadystatechange = function () {
      if (xhr.readyState === 4) {
        addLog?.('info', `[xhr] ${label} readyState=4, status: ${xhr.status}`)
        const respText = xhr.responseText || ''
        addLog?.('info', `[xhr] ${label} bodyLen: ${respText.length}`)
        resolve({
          ok: xhr.status >= 200 && xhr.status < 300,
          status: xhr.status,
          text: respText,
        })
      }
    }

    xhr.ontimeout = function () {
      addLog?.('error', `[xhr] ${label} timeout after ${timeoutMs}ms`)
      reject(new Error(`${label} timeout after ${timeoutMs}ms`))
    }

    xhr.onerror = function () {
      addLog?.('error', `[xhr] ${label} network error`)
      reject(new Error(`${label} network error`))
    }

    xhr.send(body)
  })
}

/**
 * Forwards auth-miniapp request through the Cloudflare Worker proxy.
 * Uses XMLHttpRequest because MAX WebView blocks fetch response body reading.
 */
async function proxyAuthFetch(endpoint: string, body: string): Promise<{ ok: boolean; status: number; text: string }> {
  const addLog = getAddLog()

  addLog?.('info', `[proxyAuthFetch] start`)
  addLog?.('info', `[proxyAuthFetch] supabaseUrl: ${supabaseUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] proxyUrl: ${supabaseProxyUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] endpoint: ${endpoint}`)

  if (!supabaseProxyUrl) {
    addLog?.('info', '[proxyAuthFetch] no proxy — XHR direct')
    return xhrRequest(endpoint, body, 60000, 'direct')
  }

  const proxyBaseUrl = supabaseProxyUrl.replace(/\/+$/, '')
  const proxyUrl = `${proxyBaseUrl}/api/supabase/proxy?table=__functions__/v1/auth-miniapp`

  addLog?.('info', `[proxyAuthFetch] proxy enabled: ${proxyUrl}`)

  try {
    return await xhrRequest(proxyUrl, body, 60000, 'proxy')
  } catch (err: any) {
    const msg = err?.message || ''
    addLog?.('error', `[proxyAuthFetch] proxy error: ${msg}`)
    if (msg.includes('timeout') || msg.includes('network')) {
      addLog?.('warn', '[proxyAuthFetch] falling back to direct')
      return xhrRequest(endpoint, body, 60000, 'direct')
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
    if (error?.message?.includes('timeout') || error?.message?.includes('network')) {
      addLog?.('warn', '[postInit] network error, retrying once...')
      await new Promise(r => setTimeout(r, 1000))
      return await tryAuth(endpoint, initData, platform)
    }
    throw error
  }
}
