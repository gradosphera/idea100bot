/**
 * Cloudflare Worker — proxy for Supabase REST API.
 * Free tier, works from any network.
 */

export default {
  async fetch(request) {
    const SUPABASE_URL = process.env.SUPABASE_URL || ''
    const SUPABASE_ANON = process.env.SUPABASE_ANON_KEY || ''

    const CORS_HEADERS = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'access-control-allow-headers': 'Content-Type, apikey, Authorization, Prefer, Range',
      'access-control-expose-headers': 'content-range',
    }

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS })
    }

    const url = new URL(request.url)
    const tableParam = url.searchParams.get('table')

    if (!tableParam) {
      return new Response(
        JSON.stringify({ error: 'Missing table parameter' }),
        { status: 400, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
      )
    }

    if (!SUPABASE_URL || !SUPABASE_ANON) {
      console.error('[proxy] Missing env vars:', { hasUrl: !!SUPABASE_URL, hasKey: !!SUPABASE_ANON })
      return new Response(
        JSON.stringify({ error: 'Server configuration error' }),
        { status: 503, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
      )
    }

    const method = request.method

    // Determine target URL
    let targetUrl: string

    if (tableParam.startsWith('__functions__/')) {
      const fnPath = tableParam.replace('__functions__/', '')
      targetUrl = `${SUPABASE_URL}/${fnPath}`
    } else {
      targetUrl = `${SUPABASE_URL}/rest/v1/${tableParam}`
    }

    // Build query string from remaining params
    const searchParams = new URLSearchParams()
    for (const [key, value] of url.searchParams.entries()) {
      if (key !== 'table') {
        searchParams.append(key, value)
      }
    }

    const queryString = searchParams.toString()
    const fullTargetUrl = queryString ? `${targetUrl}?${queryString}` : targetUrl

    try {
      const headers = new Headers()
      headers.set('apikey', SUPABASE_ANON)
      headers.set('Authorization', `Bearer ${SUPABASE_ANON}`)
      headers.set('Content-Type', 'application/json')

      // Forward relevant headers
      const forwardedHeaders = ['Prefer', 'Range', 'If-None-Match']
      for (const h of forwardedHeaders) {
        const val = request.headers.get(h)
        if (val) {
          headers.set(h, val)
        }
      }

      const fetchOptions: RequestInit = {
        method,
        headers,
      }

      // Forward body for non-GET requests
      if (method !== 'GET' && method !== 'HEAD') {
        const body = await request.text()
        if (body) {
          fetchOptions.body = body
        }
      }

      const response = await fetch(fullTargetUrl, fetchOptions)

      // Forward response headers
      const responseHeaders = new Headers()
      responseHeaders.set('Content-Type', response.headers.get('Content-Type') || 'application/json')

      const contentRange = response.headers.get('content-range')
      if (contentRange) {
        responseHeaders.set('content-range', contentRange)
      }

      Object.entries(CORS_HEADERS).forEach(([key, value]) => {
        responseHeaders.set(key, value)
      })

      const data = await response.text()

      return new Response(data, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      })
    } catch (error: any) {
      console.error('[proxy] Error:', error.message)
      return new Response(
        JSON.stringify({ error: `Network error: ${error.message}` }),
        { status: 502, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
      )
    }
  },
}
