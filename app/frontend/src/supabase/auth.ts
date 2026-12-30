import type { AuthResponse } from './types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseProxyUrl = import.meta.env.VITE_SUPABASE_PROXY_URL || ''

function getAddLog() {
  return (window as any).__debugTerminal_addLog
}

/**
 * Проверяет, есть ли в URL auth_result от redirect auth.
 * Возвращает AuthResponse если есть, иначе null.
 */
function getAuthResultFromUrl(): AuthResponse | null {
  const addLog = getAddLog()
  try {
    let authResultParam: string | null = null

    // 1. window.name — set by Worker HTML redirect
    try {
      if (window.name && window.name.startsWith('auth_result:')) {
        authResultParam = JSON.parse(window.name.substring('auth_result:'.length))
        window.name = ''
      }
    } catch {}

    // 2. Hash fragment
    if (!authResultParam) {
      try {
        const hashParams = new URLSearchParams(window.location.hash.split('?')[1] || '')
        authResultParam = hashParams.get('auth_result')
      } catch {}
    }

    // 3. localStorage
    if (!authResultParam) {
      try {
        const stored = localStorage.getItem('auth_result')
        if (stored) {
          authResultParam = stored
          localStorage.removeItem('auth_result')
        }
      } catch {}
    }

    // 4. Query string
    if (!authResultParam) {
      try {
        const urlParams = new URLSearchParams(window.location.search)
        authResultParam = urlParams.get('auth_result')
      } catch {}
    }

    if (authResultParam) {
      addLog?.('info', '[url] auth_result found, parsing...')
      try {
        const result: AuthResponse = JSON.parse(authResultParam)
        addLog?.('step', `[url] auth success: user_id=${result.user_id}`)
        // Clean URL
        try {
          const url = new URL(window.location.href)
          url.search = ''
          url.hash = ''
          window.history.replaceState({}, '', url.toString())
        } catch {}
        return result
      } catch (parseErr) {
        addLog?.('error', `[url] parse error: ${parseErr}`)
        return null
      }
    }
  } catch (err: any) {
    addLog?.('error', `[url] failed to parse auth_result: ${err?.message || String(err)}`)
  }
  return null
}

/**
 * MAX WebView полностью изолирован — fetch/XHR заблокированы.
 * MAX SDK transport не имеет HTTP API — только event-based API.
 * Используем openLink для перенаправления на Cloudflare Worker.
 */
export function maxRedirectAuth(
  initData: string,
  platform: 'telegram' | 'max',
): Promise<AuthResponse> {
  return new Promise((_, reject) => {
    const addLog = getAddLog()
    const anyWindow = window as any
    const webApp = anyWindow.WebApp

    addLog?.('info', '[maxRedirect] starting redirect auth...')

    // Build redirect URL with callback
    const currentUrl = window.location.href.split('#')[0]
    const redirectUrl = `${supabaseProxyUrl}/api/auth-miniapp?initData=${encodeURIComponent(initData)}&platform=${platform}&callback=${encodeURIComponent(currentUrl)}`
    addLog?.('info', `[maxRedirect] redirecting to: ${redirectUrl}`)

    // Timeout: if openLink doesn't resolve within 10s, reject
    const timeoutId = setTimeout(() => {
      addLog?.('error', '[maxRedirect] timeout after 10s — openLink did not resolve')
      reject(new Error('openLink timeout'))
    }, 10000)

    // Try openLink first
    if (webApp?.openLink) {
      addLog?.('info', '[maxRedirect] using openLink...')
      try {
        const result = webApp.openLink(redirectUrl)
        addLog?.('info', `[maxRedirect] openLink returned: ${result}`)
        // openLink may return void or Promise<boolean>
        if (result && typeof (result as any).then === 'function') {
          ;(result as Promise<boolean>).then((opened: boolean) => {
            clearTimeout(timeoutId)
            addLog?.('info', `[maxRedirect] openLink result: ${opened}`)
            if (!opened) {
              reject(new Error('openLink failed'))
            }
          }).catch((err: any) => {
            clearTimeout(timeoutId)
            addLog?.('error', `[maxRedirect] openLink error: ${err?.message || String(err)}`)
            reject(err)
          })
        } else {
          // openLink returned void/undefined — redirect happened, wait for callback
          addLog?.('info', '[maxRedirect] openLink returned void — waiting for callback')
        }
      } catch (err: any) {
        clearTimeout(timeoutId)
        addLog?.('error', `[maxRedirect] openLink error: ${err?.message || String(err)}`)
        reject(err)
      }
      return
    }

    // Fallback: openMaxLink
    if (webApp?.openMaxLink) {
      addLog?.('info', '[maxRedirect] using openMaxLink...')
      try {
        const result = webApp.openMaxLink(redirectUrl)
        addLog?.('info', `[maxRedirect] openMaxLink returned: ${result}`)
        if (result && typeof (result as any).then === 'function') {
          ;(result as Promise<void>).catch((err: any) => {
            clearTimeout(timeoutId)
            addLog?.('error', `[maxRedirect] openMaxLink error: ${err?.message || String(err)}`)
            reject(err)
          })
        }
      } catch (err: any) {
        clearTimeout(timeoutId)
        addLog?.('error', `[maxRedirect] openMaxLink error: ${err?.message || String(err)}`)
        reject(err)
      }
      return
    }

    // Fallback: window.open
    addLog?.('info', '[maxRedirect] using window.open...')
    const w = window.open(redirectUrl, '_blank')
    if (w) {
      addLog?.('info', '[maxRedirect] window.open succeeded')
    } else {
      addLog?.('error', '[maxRedirect] window.open failed')
      clearTimeout(timeoutId)
      reject(new Error('window.open failed'))
    }
  })
}

/**
 * Forwards auth-miniapp request through the Cloudflare Worker proxy.
 * Uses openLink redirect because MAX WebView blocks all HTTP.
 */
async function proxyAuthFetch(endpoint: string, body: string): Promise<{ ok: boolean; status: number; text: string }> {
  const addLog = getAddLog()

  addLog?.('info', `[proxyAuthFetch] start`)
  addLog?.('info', `[proxyAuthFetch] supabaseUrl: ${supabaseUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] proxyUrl: ${supabaseProxyUrl || '(empty)'}`)
  addLog?.('info', `[proxyAuthFetch] endpoint: ${endpoint}`)

  if (!supabaseProxyUrl) {
    addLog?.('info', '[proxyAuthFetch] no proxy — redirect auth')
    return redirectAuth(body)
  }

  addLog?.('info', `[proxyAuthFetch] proxy enabled: ${supabaseProxyUrl}`)

  return await redirectAuth(body)
}

async function redirectAuth(body: string): Promise<{ ok: boolean; status: number; text: string }> {
  const addLog = getAddLog()
  addLog?.('info', '[redirectAuth] using redirect method...')

  // Parse body to get initData and platform
  const bodyObj = JSON.parse(body)
  const { initData, platform } = bodyObj

  try {
    const result = await maxRedirectAuth(initData, platform)
    addLog?.('info', `[redirectAuth] success, user_id: ${result.user_id}`)
    return { ok: true, status: 200, text: JSON.stringify(result) }
  } catch (err: any) {
    addLog?.('error', `[redirectAuth] failed: ${err?.message || String(err)}`)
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

  // First check if we got auth_result from redirect callback
  const cachedResult = getAuthResultFromUrl()
  if (cachedResult) {
    addLog?.('info', '[postInit] using cached auth_result from URL')
    return cachedResult
  }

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
