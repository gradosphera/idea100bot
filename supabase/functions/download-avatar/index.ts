// Edge Function: download-avatar
// Скачивает аватар по URL (Telegram/MAX) и возвращает base64.
// Используется для обхода CORS-ограничений Telegram.

Deno.serve(async (req: Request) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type',
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405, headers: corsHeaders })
  }

  try {
    const body = await req.json()
    const { url, token }: { url: string; token?: string } = body
    console.log('[download-avatar] received URL:', url)

    if (!url) {
      return new Response(JSON.stringify({ error: 'Missing url' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    // Скачиваем изображение серверно (обход CORS)
    console.log('[download-avatar] fetching image...')
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'MtongaBot/1.0' },
    })
    console.log('[download-avatar] fetch status:', resp.status)

    if (!resp.ok) {
      const errText = await resp.text()
      console.error('[download-avatar] fetch failed:', errText)
      return new Response(JSON.stringify({ error: 'Failed to fetch avatar', status: resp.status }), {
        status: 502,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    const blob = await resp.blob()
    console.log('[download-avatar] blob size:', blob.size, 'type:', blob.type)

    // Сжимаем до 128x128 через canvas
    const canvas = new OffscreenCanvas(128, 128)
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return new Response(JSON.stringify({ error: 'Canvas context unavailable' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    const imgBuffer = await blob.arrayBuffer()
    const img = await createImageBitmap(new Blob([imgBuffer], { type: blob.type }))

    ctx.clearRect(0, 0, 128, 128)
    ctx.drawImage(img, 0, 0, 128, 128)
    img.close()

    const dataUrl = canvas.toDataURL('image/jpeg', 0.7)
    console.log('[download-avatar] base64 length:', dataUrl.length)

    return new Response(JSON.stringify({ base64: dataUrl }), {
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    })
  } catch (error) {
    console.error('[download-avatar] error:', error)
    return new Response(JSON.stringify({ error: 'Internal server error', detail: String(error) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    })
  }
})
