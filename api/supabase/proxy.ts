/**
 * Vercel Edge Function — proxy for Supabase REST API and Edge Functions.
 *
 * This bypasses IP-based rate limiting and network restrictions by forwarding
 * requests through the Vercel edge network instead of directly from the user's browser.
 *
 * Deploy to Vercel with: vercel --prod
 * Required env vars: SUPABASE_URL, SUPABASE_ANON_KEY
 */

export const config = {
  runtime: 'edge',
};

declare global {
  namespace NodeJS {
    interface ProcessEnv {
      SUPABASE_URL: string;
      SUPABASE_ANON_KEY: string;
    }
  }
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, apikey, Authorization, Prefer',
  'Access-Control-Max-Age': '86400',
};

export default async function handler(request: Request): Promise<Response> {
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

  // Determine target URL — support both REST tables and Edge Functions
  let targetUrl: string;

  if (tableParam.startsWith('__functions__/')) {
    // Edge Function: __functions__/v1/auth-miniapp -> /functions/v1/auth-miniapp
    const fnPath = tableParam.replace('__functions__/', '');
    targetUrl = `${SUPABASE_URL}/${fnPath}`;
  } else {
    // REST table: /rest/v1/TABLE_NAME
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

    // Forward Prefer header if present
    const preferHeader = request.headers.get('Prefer');
    if (preferHeader) {
      headers.set('Prefer', preferHeader);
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

    // Forward content-range for count
    const contentRange = response.headers.get('content-range');
    if (contentRange) {
      responseHeaders.set('content-range', contentRange);
    }

    // Forward CORS headers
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
