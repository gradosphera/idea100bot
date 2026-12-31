/**
 * Cloudflare Worker — proxy for Supabase REST API.
 * Free tier, works from any network.
 */

interface AuthResponse {
  user_id: string
  external_id: string
  platform: string
  username: string | null
  first_name: string
  last_name: string | null
  photo_url: string | null
  photo_base64: string | null
  is_admin?: boolean
  start_param?: string
  mini_app_url?: string
}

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
        const body = (await request.json()) as { imageUrl?: string }
        const imageUrl = body.imageUrl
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

    // Auth miniapp POST endpoint: /api/auth-miniapp (POST)
    // Accepts both JSON and form-urlencoded bodies
    if (url.pathname === '/api/auth-miniapp' && request.method === 'POST') {
      try {
        const contentType = request.headers.get('content-type') || ''
        let initData: string | null = null
        let platform = 'max'
        let callback: string | null = null

        if (contentType.includes('application/json')) {
          // JSON body from fetch()
          const body = JSON.parse(await request.text())
          initData = body.initData || null
          platform = body.platform || 'max'
          callback = body.callback || null
        } else {
          // Form-urlencoded body from HTML form POST
          const bodyText = await request.text()
          const formData = new URLSearchParams(bodyText)
          initData = formData.get('initData')
          platform = formData.get('platform') || 'max'
          callback = formData.get('callback')
        }

        if (!initData) {
          return new Response(JSON.stringify({ error: 'Missing initData parameter' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', 'access-control-allow-origin': '*' },
          })
        }

        console.log('[auth-miniapp] platform:', platform, 'initDataLen:', initData.length)

        // Call Supabase auth-miniapp function server-side (no CORS issues)
        const authUrl = `${SUPABASE_URL}/functions/v1/auth-miniapp`
        const response = await fetch(authUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': SUPABASE_ANON,
            'Authorization': `Bearer ${SUPABASE_ANON}`,
          },
          body: JSON.stringify({ initData, platform }),
        })

        const text = await response.text()
        console.log('[auth-miniapp] status:', response.status, 'body:', text.substring(0, 500))

        if (!response.ok) {
          return new Response(text, {
            status: response.status,
            headers: {
              'Content-Type': 'application/json',
              'access-control-allow-origin': '*',
            },
          })
        }

        // Parse auth result
        const authResult: AuthResponse = JSON.parse(text)
        const shortResult = {
          user_id: authResult.user_id,
          external_id: authResult.external_id,
          platform: authResult.platform,
          username: authResult.username,
          first_name: authResult.first_name,
          last_name: authResult.last_name,
          photo_url: authResult.photo_url,
          is_admin: authResult.is_admin,
          start_param: authResult.start_param,
          mini_app_url: authResult.mini_app_url,
        }

        // For MAX platform: return HTML with postMessage so iframe can send it to parent
        if (platform === 'max') {
          const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Auth</title></head><body><script>
            var result = ${JSON.stringify(shortResult)};
            window.parent.postMessage({ type: 'auth_result', data: result }, '*');
            // Also store in window.name for redirect fallback
            window.name = 'auth_result:' + JSON.stringify(result);
          </script></body></html>`
          return new Response(html, {
            status: 200,
            headers: {
              'Content-Type': 'text/html',
              'access-control-allow-origin': '*',
            },
          })
        }

        // For Telegram: return JSON directly
        return new Response(text, {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'access-control-allow-origin': '*',
          },
        })
      } catch (error: any) {
        console.error('[auth-miniapp] error:', error.message)
        return new Response(
          JSON.stringify({ error: `Internal error: ${error.message}` }),
          { status: 500, headers: { 'Content-Type': 'application/json', 'access-control-allow-origin': '*' } }
        )
      }
    }

    // Auth miniapp GET endpoint: /api/auth-miniapp?initData=...&platform=...&callback=...
    // Redirect auth: authorize via Supabase, then redirect back to callback with auth_result
    if (url.pathname === '/api/auth-miniapp' && request.method === 'GET') {
      try {
        const initData = url.searchParams.get('initData')
        const platform = url.searchParams.get('platform') || 'max'
        const callback = url.searchParams.get('callback')

        if (!initData) {
          return new Response(JSON.stringify({ error: 'Missing initData parameter' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', 'access-control-allow-origin': '*' },
          })
        }

        console.log('[auth-miniapp] platform:', platform, 'initDataLen:', initData.length)

        // Call Supabase auth-miniapp function server-side (no CORS issues)
        const authUrl = `${SUPABASE_URL}/functions/v1/auth-miniapp`
        const response = await fetch(authUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': SUPABASE_ANON,
            'Authorization': `Bearer ${SUPABASE_ANON}`,
          },
          body: JSON.stringify({ initData, platform }),
        })

        const text = await response.text()
        console.log('[auth-miniapp] status:', response.status, 'body:', text.substring(0, 500))

        if (!response.ok) {
          return new Response(text, {
            status: response.status,
            headers: {
              'Content-Type': 'application/json',
              'access-control-allow-origin': '*',
            },
          })
        }

        // Parse auth result and redirect back to callback URL
        const authResult: AuthResponse = JSON.parse(text)
        const shortResult = {
          user_id: authResult.user_id,
          external_id: authResult.external_id,
          platform: authResult.platform,
          username: authResult.username,
          first_name: authResult.first_name,
          last_name: authResult.last_name,
          photo_url: authResult.photo_url,
          is_admin: authResult.is_admin,
          start_param: authResult.start_param,
          mini_app_url: authResult.mini_app_url,
        }
        const shortJson = JSON.stringify(shortResult)
        const callbackUrl = callback
          ? `${callback}?auth_result=${encodeURIComponent(shortJson)}`
          : `${url.origin.split('/api')[0]}?auth_result=${encodeURIComponent(shortJson)}`

        console.log('[auth-miniapp] redirecting with short result to:', callbackUrl.substring(0, 150))

        return new Response(null, {
          status: 302,
          headers: {
            'Location': callbackUrl,
            'access-control-allow-origin': '*',
          },
        })
      } catch (error: any) {
        console.error('[auth-miniapp] error:', error.message)
        return new Response(
          JSON.stringify({ error: `Internal error: ${error.message}` }),
          { status: 500, headers: { 'Content-Type': 'application/json', 'access-control-allow-origin': '*' } }
        )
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

    // Determine target URL
    let targetUrl: string

    if (tableParam.startsWith('__functions__/')) {
      const fnPath = tableParam.replace('__functions__/', '')
      // __functions__/v1/auth-miniapp -> /functions/v1/auth-miniapp
      targetUrl = `${SUPABASE_URL}/functions/${fnPath}`
    } else {
      targetUrl = `${SUPABASE_URL}/rest/v1/${tableParam}`
    }

    // For POST/PUT/PATCH: strip all query params — Supabase REST doesn't accept them for mutations
    // (body contains all data). Supabase JS client adds select=* which causes 400.
    let fullTargetUrl = targetUrl
    if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
      fullTargetUrl = targetUrl
    } else {
      const searchParams = new URLSearchParams()
      for (const [key, value] of url.searchParams.entries()) {
        if (key !== 'table') {
          searchParams.append(key, value)
        }
      }
      const qs = searchParams.toString()
      fullTargetUrl = qs ? `${targetUrl}?${qs}` : targetUrl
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

      const fetchOptions: RequestInit = {
        method,
        headers,
      }

      // Forward body for non-GET requests
      if (method !== 'GET' && method !== 'HEAD') {
        let body = await request.text()
        let isFormBody = false
        if (body) {
          // If body is form-urlencoded with _body field, extract it as JSON body
          // This allows form POST (from MAX WebView) to work
          if (body.startsWith('_body=')) {
            try {
              const params = new URLSearchParams(body)
              body = decodeURIComponent(params.get('_body') || '')
              isFormBody = true
            } catch { /* keep original body */ }
          }
          fetchOptions.body = body
        }
        // Don't override Content-Type for form body (Worker sets it to application/json)
        if (!isFormBody) {
          headers.set('Content-Type', 'application/json')
        } else {
          headers.set('Content-Type', 'application/json')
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

      // Forward CORS headers
      responseHeaders.set('access-control-allow-origin', '*')
      responseHeaders.set('access-control-expose-headers', '*')
      responseHeaders.set('access-control-allow-credentials', 'false')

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
