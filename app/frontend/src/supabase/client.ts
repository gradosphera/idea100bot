import { createClient, SupabaseClient } from '@supabase/supabase-js'

let _supabase: SupabaseClient | null = null

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || ''
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || ''
const SUPABASE_PROXY_URL = import.meta.env.VITE_SUPABASE_PROXY_URL || ''

/**
 * Forwards a Supabase REST request through the proxy.
 * Translates /rest/v1/TABLE?query -> /api/supabase/proxy?table=TABLE&query
 */
async function proxyFetch(input: string | URL | Request, options: RequestInit = {}): Promise<Response> {
  const parsed = input instanceof Request ? new URL(input.url) : new URL(input)
  const method = input instanceof Request ? input.method : (options.method || 'GET')

  // Extract table name from path: /rest/v1/tableName
  const pathParts = parsed.pathname.split('/')
  const tableIndex = pathParts.indexOf('rest') + 1
  const rawTable = tableIndex > 0 ? pathParts[tableIndex + 1] : ''
  // Remove query params from table name (e.g., "initiatives?id=eq.1" -> "initiatives")
  const table = rawTable ? rawTable.split('?')[0] : ''

  if (!table) {
    return fetch(input, options)
  }

  // Build proxy URL
  const proxyBaseUrl = SUPABASE_PROXY_URL.replace(/\/+$/, '')
  const proxyUrl = `${proxyBaseUrl}/api/supabase/proxy?table=${encodeURIComponent(table)}`

  // Forward all original query params
  const proxyParams = new URLSearchParams()
  for (const [key, value] of parsed.searchParams.entries()) {
    proxyParams.set(key, value)
  }
  const queryString = proxyParams.toString()
  const fullProxyUrl = queryString ? `${proxyUrl}&${queryString}` : proxyUrl

  // Forward headers
  const headers = new Headers(options.headers || {})
  headers.set('apikey', SUPABASE_ANON_KEY)
  headers.set('Authorization', `Bearer ${SUPABASE_ANON_KEY}`)
  headers.set('Content-Type', 'application/json')

  // Extract Prefer header from original request (works for Headers, plain objects, and Request)
  let prefer: string | null = null
  if (input instanceof Request) {
    prefer = input.headers.get('Prefer')
  } else if (options.headers instanceof Headers) {
    prefer = options.headers.get('Prefer')
  } else if (options.headers && typeof options.headers === 'object') {
    prefer = (options.headers as Record<string, string>)['Prefer'] ?? null
  }
  if (prefer) {
    headers.set('Prefer', prefer)
  }

  const proxyRequest = new Request(fullProxyUrl, {
    method,
    headers,
    body: input instanceof Request ? await input.text() : options.body,
  })

  // 30 second timeout (Android WebView can be significantly slower)
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 30000)

  try {
    const response = await fetch(proxyRequest, { signal: controller.signal })
    clearTimeout(timeoutId)

    // Cloudflare Worker proxy may return 400 for POST with select=* (Supabase .select() after .insert())
    // Fall back to direct fetch in this case
    if (response.status === 400 && method === 'POST') {
      const bodyText = await response.text()
      console.error('[proxy] proxy 400 response body:', bodyText)
      console.warn('[proxy] proxy returned 400, falling back to direct fetch for:', parsed.pathname)
      return fetch(input, options)
    }

    // Handle null body responses (204 No Content for DELETE)
    const status = response.status
    const bodyText = (status !== 204 && status !== 205) ? await response.text() : null

    return new Response(bodyText, {
      status,
      statusText: response.statusText,
      headers: response.headers,
    })
  } catch (err: any) {
    clearTimeout(timeoutId)
    const msg = err?.message || ''
    // Distinguish timeout abort from real network failures
    if (msg.includes('aborted') || msg.includes('abort')) {
      throw new Error('Request timed out (network too slow or server not responding)')
    }
    // CORS preflight failure (e.g. PATCH not allowed by proxy) — try direct fetch
    if (msg.includes('failed to fetch') || msg.includes('NetworkError') || msg.includes('network') || msg.includes('CORS') || msg.includes('cors')) {
      console.warn('[proxy] proxy fetch failed (CORS/network), falling back to direct fetch for:', parsed.pathname)
      return fetch(input, options)
    }
    throw new Error(`Network error: ${msg}`)
  }
}

function getClient(): SupabaseClient {
  if (!_supabase) {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      console.error('[Supabase] Missing credentials:', {
        hasUrl: !!SUPABASE_URL,
        hasKey: !!SUPABASE_ANON_KEY,
      })
      throw new Error(
        'VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be set. ' +
        'Check .env file or environment variables.'
      )
    }

    const useProxy = !!SUPABASE_PROXY_URL
    if (useProxy) {
      console.log('[Supabase] Using proxy:', SUPABASE_PROXY_URL)
    }

    const fetchFn = useProxy ? proxyFetch : undefined

    _supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      global: {
        fetch: fetchFn,
      },
    })
  }
  return _supabase
}

const client = getClient()

export const supabase = {
  get from() { return client.from.bind(client) },
  get auth() { return client.auth },
  channel(...args: Parameters<SupabaseClient['channel']>) { return client.channel(...args) },
  removeChannel(...args: Parameters<SupabaseClient['removeChannel']>) { return client.removeChannel(...args) },
  removeAllChannels(...args: Parameters<SupabaseClient['removeAllChannels']>) { return client.removeAllChannels(...args) },
} as SupabaseClient
