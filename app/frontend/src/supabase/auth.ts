import type { AuthResponse } from './types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseProxyUrl = import.meta.env.VITE_SUPABASE_PROXY_URL || ''

function getAddLog() {
  return (window as any).__debugTerminal_addLog
}

/**
 * Выполняет POST-запрос через скрытую форму (form submit).
 * Работает в MAX WebView где fetch/XHR заблокированы.
 * Возвращает результат через poll на скрытом iframe.
 */
function formPost(
  url: string,
  body: string,
  timeoutMs: number,
): Promise<{ ok: boolean; status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const addLog = getAddLog()
    addLog?.('info', `[formPost] start: ${url}`)

    // Create hidden iframe to catch response
    const iframe = document.createElement('iframe')
    iframe.style.display = 'none'
    iframe.name = 'formpost-iframe-' + Date.now()
    document.body.appendChild(iframe)

    // Create hidden form
    const form = document.createElement('form')
    form.action = url
    form.method = 'POST'
    form.target = iframe.name
    form.style.display = 'none'

    // Hidden field for body
    const bodyField = document.createElement('input')
    bodyField.type = 'hidden'
    bodyField.name = '_body'
    bodyField.value = body
    form.appendChild(bodyField)

    document.body.appendChild(form)
    form.submit()

    // Listen for response in iframe
    let settled = false
    const settle = (ok: boolean, status: number, text: string) => {
      if (settled) return
      settled = true
      try {
        document.body.removeChild(form)
        document.body.removeChild(iframe)
      } catch {}
      resolve({ ok, status, text })
    }

    // Poll iframe for response
    const pollInterval = setInterval(() => {
      if (settled) {
        clearInterval(pollInterval)
        return
      }
      try {
        const iframeDoc = iframe.contentDocument || (iframe as any).contentWindow?.document
        if (iframeDoc && iframeDoc.body?.textContent) {
          const text = iframeDoc.body.textContent
          addLog?.('info', `[formPost] iframe response received, bodyLen: ${text.length}`)
          settle(true, 200, text)
          clearInterval(pollInterval)
          clearTimeout(timeoutTimer)
        }
      } catch {
        // Cross-origin, can't read
      }
    }, 100)

    // Timeout
    const timeoutTimer = setTimeout(() => {
      if (!settled) {
        addLog?.('error', `[formPost] timeout after ${timeoutMs}ms`)
        clearInterval(pollInterval)
        try {
          document.body.removeChild(form)
          document.body.removeChild(iframe)
        } catch {}
        reject(new Error(`formPost timeout after ${timeoutMs}ms`))
      }
    }, timeoutMs)

    // iframe load event
    iframe.onload = () => {
      if (settled) return
      try {
        const iframeDoc = iframe.contentDocument || (iframe as any).contentWindow?.document
        if (iframeDoc && iframeDoc.body?.textContent?.length > 0) {
          const text = iframeDoc.body.textContent
          addLog?.('info', `[formPost] iframe load, bodyLen: ${text.length}`)
          settle(true, 200, text)
          clearInterval(pollInterval)
          clearTimeout(timeoutTimer)
        }
      } catch {
        // Cross-origin, can't read
      }
    }
  })
}

/**
 * Forwards auth-miniapp request through the Cloudflare Worker proxy.
 * Uses form POST because MAX WebView blocks fetch/XHR.
 */
async function proxyAuthFetch(endpoint: string, body: string): Promise<{ ok: boolean; status: number; text: string }> {
  const addLog = getAddLog()

  addLog?.('info', `[proxyAuthFetch] start`)
  addLog?.('info', `[proxyAuthFetch] supabaseUrl: ${supabaseUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] proxyUrl: ${supabaseProxyUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] endpoint: ${endpoint}`)

  if (!supabaseProxyUrl) {
    addLog?.('info', '[proxyAuthFetch] no proxy — form POST direct')
    return formPost(endpoint, body, 60000)
  }

  const proxyBaseUrl = supabaseProxyUrl.replace(/\/+$/, '')
  const proxyUrl = `${proxyBaseUrl}/api/supabase/proxy?table=__functions__/v1/auth-miniapp`

  addLog?.('info', `[proxyAuthFetch] proxy enabled: ${proxyUrl}`)

  try {
    return await formPost(proxyUrl, body, 60000)
  } catch (err: any) {
    const msg = err?.message || ''
    addLog?.('error', `[proxyAuthFetch] proxy error: ${msg}`)
    if (msg.includes('timeout') || msg.includes('network')) {
      addLog?.('warn', '[proxyAuthFetch] falling back to direct')
      return formPost(endpoint, body, 60000)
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
