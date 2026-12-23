import { createClient, SupabaseClient } from '@supabase/supabase-js'

let _supabase: SupabaseClient | null = null

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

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
