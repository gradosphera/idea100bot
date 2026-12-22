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

export async function postInit(
  initData: string,
  platform: 'telegram' | 'max',
): Promise<AuthResponse> {
  const endpoint = getAuthEndpoint()

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ initData, platform }),
    })

    if (!response.ok) {
      const text = await response.text()
      let error: { error: string }
      try {
        error = JSON.parse(text)
      } catch {
        error = { error: `Auth failed: ${response.status} ${text.substring(0, 200)}` }
      }
      console.error('Auth error:', error)
      throw new Error(error.error || 'Auth failed')
    }

    return await response.json()
  } catch (error) {
    console.error('postInit failed:', error)
    throw error
  }
}
