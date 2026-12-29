import type { AuthResponse } from './types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseProxyUrl = import.meta.env.VITE_SUPABASE_PROXY_URL || ''

function getAddLog() {
  return (window as any).__debugTerminal_addLog
}

/**
 * Выполняет POST-запрос через MAX SDK transport/requestController.
 * MAX WebView блокирует fetch/XHR к сторонним доменам.
 */
async function maxSdkRequest(url: string, body: string): Promise<{ ok: boolean; status: number; text: string }> {
  const addLog = getAddLog()
  const anyWindow = window as any
  const webApp = anyWindow.WebApp

  addLog?.('info', '[maxSdk] trying MAX SDK transport/requestController...')

  // Method 1: webApp.transport.request
  if (webApp?.transport) {
    addLog?.('info', '[maxSdk] using webApp.transport, keys: ' + Object.keys(webApp.transport).join(', '))
    if (webApp.transport.request) {
      addLog?.('info', '[maxSdk] using webApp.transport.request')
      try {
        const result = await webApp.transport.request({
          method: 'POST',
          url,
          headers: { 'Content-Type': 'application/json' },
          data: body,
        })
        addLog?.('info', `[maxSdk] transport.request ok: status=${result?.status}, bodyLen=${(result?.data || result?.text || '').length}`)
        return {
          ok: result?.status >= 200 && result?.status < 300,
          status: result?.status || 0,
          text: result?.data || result?.text || '',
        }
      } catch (err: any) {
        addLog?.('error', `[maxSdk] transport.request failed: ${err?.message || String(err)}`)
      }
    }
    // Try other possible methods on transport
    for (const key of ['sendRequest', 'fetch', 'post', 'get', 'http', 'send']) {
      if (typeof (webApp.transport as any)[key] === 'function') {
        addLog?.('info', `[maxSdk] trying transport.${key}...`)
        try {
          const result = await (webApp.transport as any)[key]({
            method: 'POST',
            url,
            headers: { 'Content-Type': 'application/json' },
            data: body,
          })
          addLog?.('info', `[maxSdk] transport.${key} ok: status=${result?.status}, bodyLen=${(result?.data || result?.text || '').length}`)
          return {
            ok: result?.status >= 200 && result?.status < 300,
            status: result?.status || 0,
            text: result?.data || result?.text || '',
          }
        } catch (err: any) {
          addLog?.('warn', `[maxSdk] transport.${key} failed: ${err?.message || String(err)}`)
        }
      }
    }
  }

  // Method 2: webApp.requestController
  if (webApp?.requestController) {
    addLog?.('info', '[maxSdk] using webApp.requestController, keys: ' + Object.keys(webApp.requestController).join(', '))
    try {
      const result = await webApp.requestController.request({
        method: 'POST',
        url,
        headers: { 'Content-Type': 'application/json' },
        body,
      })
      addLog?.('info', `[maxSdk] requestController ok: status=${result?.status}, bodyLen=${(result?.data || result?.text || '').length}`)
      return {
        ok: result?.status >= 200 && result?.status < 300,
        status: result?.status || 0,
        text: result?.data || result?.text || '',
      }
    } catch (err: any) {
      addLog?.('error', `[maxSdk] requestController failed: ${err?.message || String(err)}`)
    }

    // Try other possible methods on requestController
    for (const key of ['send', 'fetch', 'post', 'get', 'http', 'xhr']) {
      if (typeof (webApp.requestController as any)[key] === 'function') {
        addLog?.('info', `[maxSdk] trying requestController.${key}...`)
        try {
          const result = await (webApp.requestController as any)[key]({
            method: 'POST',
            url,
            headers: { 'Content-Type': 'application/json' },
            body,
          })
          addLog?.('info', `[maxSdk] requestController.${key} ok: status=${result?.status}, bodyLen=${(result?.data || result?.text || '').length}`)
          return {
            ok: result?.status >= 200 && result?.status < 300,
            status: result?.status || 0,
            text: result?.data || result?.text || '',
          }
        } catch (err: any) {
          addLog?.('warn', `[maxSdk] requestController.${key} failed: ${err?.message || String(err)}`)
        }
      }
    }
  }

  // Method 3: webApp.transport.sendRequest
  if (webApp?.transport?.sendRequest) {
    addLog?.('info', '[maxSdk] using webApp.transport.sendRequest')
    try {
      const result = await webApp.transport.sendRequest({
        method: 'POST',
        url,
        headers: { 'Content-Type': 'application/json' },
        data: body,
      })
      addLog?.('info', `[maxSdk] sendRequest ok: status=${result?.status}, bodyLen=${(result?.data || result?.text || '').length}`)
      return {
        ok: result?.status >= 200 && result?.status < 300,
        status: result?.status || 0,
        text: result?.data || result?.text || '',
      }
    } catch (err: any) {
      addLog?.('error', `[maxSdk] sendRequest failed: ${err?.message || String(err)}`)
    }
  }

  addLog?.('error', '[maxSdk] no HTTP method found in MAX SDK')
  throw new Error('MAX SDK HTTP API not available')
}

async function proxyAuthFetch(endpoint: string, body: string): Promise<{ ok: boolean; status: number; text: string }> {
  const addLog = getAddLog()

  addLog?.('info', `[proxyAuthFetch] start`)
  addLog?.('info', `[proxyAuthFetch] supabaseUrl: ${supabaseUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] proxyUrl: ${supabaseProxyUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] endpoint: ${endpoint}`)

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
  const webApp = anyWindow.WebApp

  addLog?.('info', `[proxyAuthFetch] ${label} start...`)

  // Try MAX SDK transport/requestController first
  if (webApp?.transport?.request || webApp?.transport?.sendRequest || webApp?.requestController) {
    addLog?.('info', `[proxyAuthFetch] ${label} MAX SDK transport available, trying...`)
    try {
      return await maxSdkRequest(url, body)
    } catch (err: any) {
      addLog?.('warn', `[proxyAuthFetch] ${label} MAX SDK failed: ${err?.message || String(err)}, falling back to fetch`)
    }
  } else {
    addLog?.('info', `[proxyAuthFetch] ${label} no MAX SDK transport, using fetch`)
  }

  // Fallback to fetch
  addLog?.('info', `[proxyAuthFetch] ${label} fetch start...`)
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
    // Try arrayBuffer first (fastest)
    const buf = await res.arrayBuffer()
    text = new TextDecoder().decode(buf)
    addLog?.('info', `[proxyAuthFetch] ${label} arrayBuffer ok, bodyLen: ${text.length}`)
  } catch (err: any) {
    addLog?.('error', `[proxyAuthFetch] ${label} arrayBuffer failed: ${err?.message || String(err)}`)
    try {
      const json = await res.json()
      text = JSON.stringify(json)
      addLog?.('info', `[proxyAuthFetch] ${label} json() ok, bodyLen: ${text.length}`)
    } catch (err2: any) {
      addLog?.('error', `[proxyAuthFetch] ${label} json() failed: ${err2?.message || String(err2)}`)
      try {
        text = await res.text()
        addLog?.('info', `[proxyAuthFetch] ${label} text() ok, bodyLen: ${text.length}`)
      } catch (err3: any) {
        addLog?.('error', `[proxyAuthFetch] ${label} text() failed: ${err3?.message || String(err3)}`)
        throw new Error(`Cannot read ${label} response body: ${err?.message || 'unknown'}`)
      }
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
