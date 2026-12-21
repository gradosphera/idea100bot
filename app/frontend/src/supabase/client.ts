import { createClient, SupabaseClient } from '@supabase/supabase-js'

let _supabase: SupabaseClient | null = null

function getClient(): SupabaseClient {
  if (!_supabase) {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
    const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are required')
    }
    _supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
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
