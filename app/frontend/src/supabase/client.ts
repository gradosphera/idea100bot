import { createClient, SupabaseClient } from '@supabase/supabase-js'

let _supabase: SupabaseClient | null = null

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

function createFetcher(): typeof globalThis.fetch {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are required')
  }

  return async (input: RequestInfo | URL, options: RequestInit = {}) => {
    let url: URL
    if (input instanceof Request) {
      url = new URL(input.url)
    } else if (input instanceof URL) {
      url = input
    } else {
      url = new URL(input, `http://localhost`)
    }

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
        fetch: createFetcher(),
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
