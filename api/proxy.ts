/**
 * Cloudflare Worker — proxy for Supabase REST API.
 * Free tier, works from any network.
 */

export default {
  async fetch(request, env) {
    const SUPABASE_URL = env.SUPABASE_URL || ''
    const SUPABASE_ANON = env.SUPABASE_ANON_KEY || ''

    // Handle CORS preflight — echo back requested headers
    if (request.method === 'OPTIONS') {
      const requestedHeaders = request.headers.get('access-control-request-headers') || ''
      return new Response(null, {
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'access-control-allow-headers': requestedHeaders || 'Content-Type, apikey, Authorization, Prefer, Range',
          'access-control-expose-headers': 'content-range',
          'access-control-max-age': '86400',
        },
      })
    }

    const url = new URL(request.url)
    const tableParam = url.searchParams.get('table')

    // Avatar download endpoint: /api/avatar?url=<telegram_url>
    if (url.pathname === '/api/avatar' && request.method === 'POST') {
      try {
        const { imageUrl }: { imageUrl: string } = await request.json()
        if (!imageUrl) {
          return new Response(JSON.stringify({ error: 'Missing imageUrl' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', 'access-control-allow-origin': '*' },
          })
        }

        // Fetch image server-side (no CORS issues)
        const resp = await fetch(imageUrl, {
          headers: { 'User-Agent': 'MtongaBot/1.0' },
        })

        if (!resp.ok) {
          return new Response(JSON.stringify({ error: 'Failed to fetch image', status: resp.status }), {
            status: 502,
            headers: { 'Content-Type': 'application/json', 'access-control-allow-origin': '*' },
          })
        }

        const blob = await resp.blob()
        const buffer = await blob.arrayBuffer()

        // Convert to base64 data URL (no canvas — Cloudflare Workers doesn't support it)
        const bytes = new Uint8Array(buffer)
        let binary = ''
        for (let i = 0; i < bytes.length; i++) {
          binary += String.fromCharCode(bytes[i])
        }
        const base64 = btoa(binary)
        const mimeType = blob.type || 'image/jpeg'
        const dataUrl = `data:${mimeType};base64,${base64}`

        console.log('[avatar proxy] converted blob to base64:', dataUrl.length, 'bytes, type:', mimeType)

        return new Response(JSON.stringify({ base64: dataUrl }), {
          headers: {
            'Content-Type': 'application/json',
            'access-control-allow-origin': '*',
          },
        })
      } catch (error) {
        return new Response(JSON.stringify({ error: 'Internal error', detail: String(error) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', 'access-control-allow-origin': '*' },
        })
      }
    }

    if (!tableParam) {
      return new Response(
        JSON.stringify({ error: 'Missing table parameter' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      )
    }

    if (!SUPABASE_URL || !SUPABASE_ANON) {
      return new Response(
        JSON.stringify({ error: 'Server configuration error' }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      )
    }

    const method = request.method

    // Debug: log incoming request with all headers
    const allParams = new URLSearchParams(url.searchParams).toString()
    console.log(`[proxy] ${method} /rest/v1/${tableParam}?${allParams}`)
    console.log(`[proxy] all incoming headers:`, Object.fromEntries(request.headers.entries()))

    // Determine target URL
    let targetUrl: string

    if (tableParam.startsWith('__functions__/')) {
      const fnPath = tableParam.replace('__functions__/', '')
      // __functions__/v1/auth-miniapp -> /functions/v1/auth-miniapp
      targetUrl = `${SUPABASE_URL}/functions/${fnPath}`
    } else {
      targetUrl = `${SUPABASE_URL}/rest/v1/${tableParam}`
    }

    // Build query string from remaining params
    // For POST/PUT/PATCH mutations, Supabase REST doesn't accept query params
    // (body contains all data). Strip all query params for mutations.
    let queryString = ''
    let fullTargetUrl = targetUrl

    if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
      console.log(`[proxy] ${method} ${tableParam} — stripping all query params for mutation`)
    } else {
      const searchParams = new URLSearchParams()
      for (const [key, value] of url.searchParams.entries()) {
        if (key !== 'table') {
          searchParams.append(key, value)
        }
      }
      queryString = searchParams.toString()
      fullTargetUrl = queryString ? `${targetUrl}?${queryString}` : targetUrl
    }

    try {
      const headers = new Headers()
      headers.set('apikey', SUPABASE_ANON)
      headers.set('Authorization', `Bearer ${SUPABASE_ANON}`)
      headers.set('Content-Type', 'application/json')

      // Forward all relevant headers from the original request
      const forwardedHeaders = ['Prefer', 'Range', 'If-None-Match', 'accept-profile', 'x-supabase-api-version']
      for (const h of forwardedHeaders) {
        const val = request.headers.get(h)
        if (val) {
          headers.set(h, val)
        }
      }

      // Reset Supabase REST schema cache for mutations to pick up new columns
      if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
        headers.set('Prefer', 'reset-schema-cache')
      }

      const fetchOptions: RequestInit = {
        method,
        headers,
      }

      // Forward body for non-GET requests
      if (method !== 'GET' && method !== 'HEAD') {
        const body = await request.text()
        console.log(`[proxy] body:`, body)
        if (body) {
          fetchOptions.body = body
        }
      }

      console.log(`[proxy] target:`, fullTargetUrl)
      console.log(`[proxy] outgoing headers:`, Object.fromEntries(headers.entries()))
      console.log(`[proxy] outgoing body:`, fetchOptions.body)
      const response = await fetch(fullTargetUrl, fetchOptions)
      console.log(`[proxy] response status:`, response.status)

      // Forward response headers
      const responseHeaders = new Headers()
      responseHeaders.set('Content-Type', response.headers.get('Content-Type') || 'application/json')

      const contentRange = response.headers.get('content-range')
      if (contentRange) {
        responseHeaders.set('content-range', contentRange)
      }

      // Forward CORS headers
      responseHeaders.set('access-control-allow-origin', '*')
      responseHeaders.set('access-control-expose-headers', 'content-range')

      // Debug header for browser network tab
      responseHeaders.set('x-proxy-debug', `${method} ${tableParam} -> ${fullTargetUrl} (${response.status})`)

      // Null body status codes (1xx, 204, 304) cannot have a body
      const nullBodyStatuses = [100, 101, 102, 204, 205, 304]
      if (nullBodyStatuses.includes(response.status)) {
        responseHeaders.delete('Content-Type')
        return new Response(null, {
          status: response.status,
          statusText: response.statusText,
          headers: responseHeaders,
        })
      }

      let data = await response.text()

      // Log error responses for debugging
      if (response.status >= 400) {
        console.log(`[proxy] error response (${response.status}):`, data)
      }

      // When Supabase client uses .single(), it sends x-supabase-api-version: rpc-query
      // The REST API may still return an array; unwrap to single object for client compatibility
      const apiVersion = request.headers.get('x-supabase-api-version')
      if (method === 'GET' && apiVersion === 'rpc-query') {
        try {
          const parsed = JSON.parse(data)
          if (Array.isArray(parsed) && parsed.length === 1) {
            data = JSON.stringify(parsed[0])
          }
        } catch { /* not JSON, leave as-is */ }
      }

      return new Response(data, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      })
    } catch (error: any) {
      return new Response(
        JSON.stringify({ error: `Network error: ${error.message}` }),
        { status: 502, headers: { 'Content-Type': 'application/json' } }
      )
    }
  },
}
