# Supabase Proxy

Vercel Edge Function that proxies Supabase REST API requests.

## Purpose

Bypasses IP-based rate limiting and network restrictions by forwarding requests through the Vercel edge network instead of directly from the user's browser.

## Deployment

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel --prod
```

## Required Environment Variables

Set these in Vercel dashboard or via CLI:

```bash
vercel env add SUPABASE_URL
vercel env add SUPABASE_ANON_KEY
```

## Usage

The proxy is automatically used by the frontend when `VITE_SUPABASE_PROXY_URL` is set in the frontend environment.

Frontend configuration in `.env`:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY
VITE_SUPABASE_PROXY_URL=https://YOUR_VERCEL_PROJECT.vercel.app
```

## API

```
GET/POST/PUT/DELETE /api/supabase/proxy?table=TABLE_NAME&select=*&filter=...
```

All Supabase REST API parameters are supported.
