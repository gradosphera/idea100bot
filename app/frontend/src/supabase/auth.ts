import type { AuthResponse } from './types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseProxyUrl = import.meta.env.VITE_SUPABASE_PROXY_URL || ''

function getAddLog() {
  return (window as any).__debugTerminal_addLog
}

/**
 * Выполняет HTTP запрос через MAX SDK transport.webviewBridge.
 * MAX WebView блокирует fetch/XHR — только нативный мост работает.
 */
function maxBridgeRequest(
  url: string,
  body: string,
  timeoutMs: number,
  label: string,
): Promise<{ ok: boolean; status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const addLog = getAddLog()
    const anyWindow = window as any
    const webApp = anyWindow.WebApp
    const transport = webApp?.transport

    addLog?.('info', `[maxBridge] ${label} start: ${url}`)
    addLog?.('info', `[maxBridge] ${label} transport type: ${typeof transport}`)
    addLog?.('info', `[maxBridge] ${label} transport keys: ${Object.keys(transport || {}).join(', ')}`)

    if (!transport) {
      addLog?.('error', `[maxBridge] ${label} no transport`)
      reject(new Error('No transport'))
      return
    }

    // Try different transport methods
    const methods = ['webviewBridge', 'messageCallback', 'sendEvent', 'call', 'invoke', 'request']
    let methodIndex = 0

    function tryNextMethod() {
      if (methodIndex >= methods.length) {
        addLog?.('error', `[maxBridge] ${label} no working method found`)
        reject(new Error('No working transport method'))
        return
      }

      const methodName = methods[methodIndex]
      methodIndex++

      const method = (transport as any)[methodName]
      if (typeof method !== 'function') {
        addLog?.('info', `[maxBridge] ${label} ${methodName} is not a function`)
        tryNextMethod()
        return
      }

      addLog?.('info', `[maxBridge] ${label} trying transport.${methodName}...`)

      // Set up response listener before calling
      const listenerKey = `maxbridge_${Date.now()}_${Math.random().toString(36).slice(2)}`

      // Try to set up onmessage/onmessageerror on transport
      // MAX SDK bridge typically uses postMessage pattern
      const origOnMessage = anyWindow.onmessage
      let bridgeResolved = false

      const handleMessage = (event: MessageEvent) => {
        if (bridgeResolved) return
        const data = event.data
        if (typeof data === 'object' && data !== null) {
          // Check if this is our bridge response
          if (data.__maxBridge === listenerKey || data.type === listenerKey || data.method === methodName) {
            bridgeResolved = true
            addLog?.('info', `[maxBridge] ${label} ${methodName} response:`, JSON.stringify(data).substring(0, 500))
            const text = typeof data === 'string' ? data : JSON.stringify(data)
            resolve({ ok: true, status: 200, text })
            anyWindow.removeEventListener('message', handleMessage)
            clearTimeout(timeoutTimer)
          }
        }
      }

      anyWindow.addEventListener('message', handleMessage)

      // Call the method
      try {
        // Try different argument patterns
        const callPatterns = [
          // Pattern 1: { method: 'POST', url, data, headers }
          { method: 'POST', url, data: body, headers: { 'Content-Type': 'application/json' }, __maxBridge: listenerKey },
          // Pattern 2: { action: 'http', url, method, body, headers }
          { action: 'http', url, method: 'POST', body, headers: { 'Content-Type': 'application/json' }, __maxBridge: listenerKey },
          // Pattern 3: { type: 'fetch', url, method, data }
          { type: 'fetch', url, method: 'POST', data: body, __maxBridge: listenerKey },
          // Pattern 4: simple string URL
          url,
          // Pattern 5: { url, method: 'POST', body }
          { url, method: 'POST', body },
        ]

        const args = callPatterns[methodIndex % callPatterns.length]
        method.call(transport, args)
      } catch (err: any) {
        addLog?.('error', `[maxBridge] ${label} ${methodName} call failed: ${err?.message || String(err)}`)
        tryNextMethod()
      }
    }

    tryNextMethod()

    // Timeout
    const timeoutTimer = setTimeout(() => {
      if (!bridgeResolved) {
        addLog?.('error', `[maxBridge] ${label} timeout after ${timeoutMs}ms`)
        try {
          anyWindow.removeEventListener('message', handleMessage)
        } catch {}
        reject(new Error(`${label} timeout after ${timeoutMs}ms`))
      }
    }, timeoutMs)
  })
}

/**
 * Forwards auth-miniapp request through the Cloudflare Worker proxy.
 * Uses MAX SDK transport bridge because MAX WebView blocks all HTTP.
 */
async function proxyAuthFetch(endpoint: string, body: string): Promise<{ ok: boolean; status: number; text: string }> {
  const addLog = getAddLog()

  addLog?.('info', `[proxyAuthFetch] start`)
  addLog?.('info', `[proxyAuthFetch] supabaseUrl: ${supabaseUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] proxyUrl: ${supabaseProxyUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] endpoint: ${endpoint}`)

  if (!supabaseProxyUrl) {
    addLog?.('info', '[proxyAuthFetch] no proxy — bridge direct')
    return maxBridgeRequest(endpoint, body, 60000, 'direct')
  }

  const proxyBaseUrl = supabaseProxyUrl.replace(/\/+$/, '')
  const proxyUrl = `${proxyBaseUrl}/api/supabase/proxy?table=__functions__/v1/auth-miniapp`

  addLog?.('info', `[proxyAuthFetch] proxy enabled: ${proxyUrl}`)

  try {
    return await maxBridgeRequest(proxyUrl, body, 60000, 'proxy')
  } catch (err: any) {
    const msg = err?.message || ''
    addLog?.('error', `[proxyAuthFetch] proxy error: ${msg}`)
    if (msg.includes('timeout') || msg.includes('No transport') || msg.includes('No working')) {
      addLog?.('warn', '[proxyAuthFetch] falling back to direct')
      return maxBridgeRequest(endpoint, body, 60000, 'direct')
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
