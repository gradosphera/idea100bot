import type { AuthResponse } from './types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const proxyUrl = import.meta.env.VITE_SUPABASE_PROXY_URL || ''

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
    let error: { error: string; computed?: string; client?: string; dataCheckStr?: string; paramsCount?: number; firstParams?: any[] }
    try { error = JSON.parse(text) } catch { error = { error: `${response.status} ${text.substring(0, 200)}` } }
    const detail = error.computed ? `\ncomputed: ${error.computed}\nclient: ${error.client}\ndataCheckStr: ${error.dataCheckStr}\nparams: ${JSON.stringify(error.firstParams)}` : ''
    throw new Error(`[${endpoint}] ${error.error || 'Auth failed'}${detail}`)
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
  console.log('[auth] initData (first 200):', initData.substring(0, 200))
  console.log('[auth] initData (last 100):', initData.substring(initData.length - 100))
  console.log('[auth] initData hex (first 50 bytes):', [...new TextEncoder().encode(initData.substring(0, 50))].map(b => b.toString(16).padStart(2, '0')).join(' '))

  // Proxy disabled (Vercel 404) — direct to Supabase
  // if (proxyUrl) { ... }

  // Fallback: direct Supabase Edge Function
  if (supabaseUrl) {
    return await tryAuth(`${supabaseUrl}/functions/v1/auth-miniapp`, initData, platform)
  }

  throw new Error('No auth endpoint configured (VITE_SUPABASE_URL required)')
}
