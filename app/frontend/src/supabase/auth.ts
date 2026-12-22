import type { AuthResponse } from './types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const proxyUrl = import.meta.env.VITE_SUPABASE_PROXY_URL || ''

function getAuthEndpoint(): string {
  if (!supabaseUrl) {
    throw new Error('VITE_SUPABASE_URL is required')
  }

  // Try proxy first if available
  if (proxyUrl) {
    return `${proxyUrl}/api/supabase/proxy?table=__functions__/v1/auth-miniapp`
  }

  // Fallback: direct Supabase Edge Function
  return `${supabaseUrl}/functions/v1/auth-miniapp`
}

async function tryAuth(endpoint: string, initData: string, platform: 'telegram' | 'max'): Promise<AuthResponse> {
  console.log('[auth] trying:', endpoint)

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ initData, platform }),
  })

  const text = await response.text()
  console.log('[auth] status:', response.status, 'body:', text.substring(0, 500))

  if (!response.ok) {
    let error: { error: string }
    try { error = JSON.parse(text) } catch { error = { error: `${response.status} ${text.substring(0, 200)}` } }
    throw new Error(`[${endpoint}] ${error.error || 'Auth failed'}`)
  }

  const result: AuthResponse = JSON.parse(text)
  console.log('[auth] success, user_id:', result.user_id)
  return result
}

export async function postInit(
  initData: string,
  platform: 'telegram' | 'max',
): Promise<AuthResponse> {
  console.log('[auth] platform:', platform, 'initData.length:', initData.length)

  // Try proxy first if available
  if (proxyUrl) {
    try {
      return await tryAuth(
        `${proxyUrl}/api/supabase/proxy?table=__functions__/v1/auth-miniapp`,
        initData,
        platform,
      )
    } catch (error) {
      console.warn('[auth] proxy failed, trying direct:', error)
    }
  }

  // Fallback: direct Supabase Edge Function
  if (supabaseUrl) {
    return await tryAuth(`${supabaseUrl}/functions/v1/auth-miniapp`, initData, platform)
  }

  throw new Error('No auth endpoint configured (VITE_SUPABASE_URL required)')
}
