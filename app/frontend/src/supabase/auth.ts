import { createClient } from '@supabase/supabase-js'
import type { AuthResponse } from './types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ''

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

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
