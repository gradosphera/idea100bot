import { createClient, SupabaseClient } from '@supabase/supabase-js'
import type { AuthResponse } from './types'

let _client: SupabaseClient | null = null

function getClient(): SupabaseClient {
  if (!_client) {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
    const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are required')
    }
    _client = createClient(supabaseUrl, supabaseAnonKey)
  }
  return _client
}

export const supabase = {
  get from() { return getClient().from },
  get auth() { return getClient().auth },
  channel(...args: Parameters<SupabaseClient['channel']>) { return getClient().channel(...args) },
  removeChannel(...args: Parameters<SupabaseClient['removeChannel']>) { return getClient().removeChannel(...args) },
  removeAllChannels(...args: Parameters<SupabaseClient['removeAllChannels']>) { return getClient().removeAllChannels(...args) },
} as SupabaseClient

const AUTH_ENDPOINT = '/functions/v1/auth-miniapp'

export async function postInit(
  initData: string,
  platform: 'telegram' | 'max',
): Promise<AuthResponse> {
  const response = await fetch(AUTH_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ initData, platform }),
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Auth failed' }))
    throw new Error(error.error || 'Auth failed')
  }

  return response.json()
}
