/**
 * Vercel Edge Function — proxy for Supabase REST API.
 *
 * This bypasses IP-based rate limiting and network restrictions by forwarding
 * requests through the Vercel edge network instead of directly from the user's browser.
 */

export const config = {
  runtime: 'edge',
  path: '/api/supabase/proxy',
};

export default async function handler(request: Request): Promise<Response> {
  const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, apikey, Authorization, Prefer, Range',
    'Access-Control-Expose-Headers': 'content-range',
  };

  // Handle CORS preflight
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_ANON = process.env.SUPABASE_ANON_KEY;

  if (!SUPABASE_URL || !SUPABASE_ANON) {
    return new Response(
      JSON.stringify({ error: 'Supabase configuration missing' }),
      { status: 503, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
    );
  }

  const url = new URL(request.url);
  const tableParam = url.searchParams.get('table');

  if (!tableParam) {
    return new Response(
      JSON.stringify({ error: 'Missing table parameter' }),
      { status: 400, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
    );
  }

  const method = request.method;

  // Determine target URL
  let targetUrl: string;

  if (tableParam.startsWith('__functions__/')) {
    const fnPath = tableParam.replace('__functions__/', '');
    targetUrl = `${SUPABASE_URL}/${fnPath}`;
  } else {
    targetUrl = `${SUPABASE_URL}/rest/v1/${tableParam}`;
  }

  // Build query string from remaining params
  const searchParams = new URLSearchParams();
  for (const [key, value] of url.searchParams.entries()) {
    if (key !== 'table') {
      searchParams.append(key, value);
    }
  }

  const queryString = searchParams.toString();
  const fullTargetUrl = queryString ? `${targetUrl}?${queryString}` : targetUrl;

  try {
    const headers = new Headers();
    headers.set('apikey', SUPABASE_ANON);
    headers.set('Authorization', `Bearer ${SUPABASE_ANON}`);
    headers.set('Content-Type', 'application/json');

    // Forward all relevant headers
    const forwardedHeaders = ['Prefer', 'Range', 'If-None-Match'];
    for (const h of forwardedHeaders) {
      const val = request.headers.get(h);
      if (val) {
        headers.set(h, val);
      }
    }

    const fetchOptions: RequestInit = {
      method,
      headers,
    };

    // Forward body for non-GET requests
    if (method !== 'GET' && method !== 'HEAD') {
      const body = await request.text();
      if (body) {
        fetchOptions.body = body;
      }
    }

    const response = await fetch(fullTargetUrl, fetchOptions);

    // Forward response headers
    const responseHeaders = new Headers();
    responseHeaders.set('Content-Type', response.headers.get('Content-Type') || 'application/json');

    const contentRange = response.headers.get('content-range');
    if (contentRange) {
      responseHeaders.set('content-range', contentRange);
    }

    Object.entries(CORS_HEADERS).forEach(([key, value]) => {
      responseHeaders.set(key, value);
    });

    const data = await response.text();

    return new Response(data, {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
    });
  } catch (error: any) {
    return new Response(
      JSON.stringify({ error: `Network error: ${error.message}` }),
      { status: 502, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
    );
  }
}
