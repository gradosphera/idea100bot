import { createClient, SupabaseClient } from '@supabase/supabase-js'

let _supabase: SupabaseClient | null = null

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const PROXY_URL = import.meta.env.VITE_SUPABASE_PROXY_URL

/**
 * Custom fetcher that routes requests through the Vercel proxy.
 * This bypasses IP-based rate limiting and network restrictions.
 */
function createProxyFetcher(): typeof globalThis.fetch {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are required')
  }

  return async (input: RequestInfo | URL, options: RequestInit = {}) => {
    // Convert input to URL
    let url: URL
    if (input instanceof Request) {
      url = new URL(input.url)
    } else if (input instanceof URL) {
      url = input
    } else {
      url = new URL(input, `http://localhost`)
    }

    if (!PROXY_URL) {
      // Fallback: direct Supabase connection
      const table = url.pathname.split('/').pop() || ''
      const fullUrl = `${SUPABASE_URL}/rest/v1/${table}${url.search}`
      return fetch(fullUrl, {
        ...options,
        headers: {
          ...options.headers,
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      })
    }

    // Build query string from URL
    const table = url.pathname.split('/').pop() || ''
    const searchParams = new URLSearchParams(url.search)

    // Forward all params except 'table' (which is the table name)
    const proxyParams = new URLSearchParams()
    for (const [key, value] of searchParams.entries()) {
      proxyParams.append(key, value)
    }

    const proxyUrl = `${PROXY_URL}/api/supabase/proxy?table=${table}&${proxyParams.toString()}`

    return fetch(proxyUrl, {
      ...options,
      headers: {
        ...options.headers,
        'Content-Type': 'application/json',
      },
    })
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

    _supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      global: {
        fetch: createProxyFetcher(),
      },
    })
  }
  return _supabase
}

export const supabase = {
  get from() { return getClient().from },
  get auth() { return getClient().auth },
  channel(...args: Parameters<SupabaseClient['channel']>) { return getClient().channel(...args) },
  removeChannel(...args: Parameters<SupabaseClient['removeChannel']>) { return getClient().removeChannel(...args) },
  removeAllChannels(...args: Parameters<SupabaseClient['removeAllChannels']>) { return getClient().removeAllChannels(...args) },
} as SupabaseClient
