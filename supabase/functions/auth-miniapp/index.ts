// Edge Function: auth-miniapp
// Авторизация через Telegram WebApp initData

Deno.serve(async (req: Request) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, authorization',
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405, headers: corsHeaders })
  }

  try {
    const body = await req.text()
    const { initData, platform }: { initData: string; platform: 'telegram' | 'max' } = JSON.parse(body)

    if (!initData || !platform) {
      return new Response(JSON.stringify({ error: 'Missing initData or platform' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    const botToken = platform === 'telegram'
      ? Deno.env.get('TELEGRAM_BOT_TOKEN') || ''
      : ''

    if (!botToken) {
      return new Response(JSON.stringify({ error: 'Bot token not configured' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    // === Верификация initData через Telegram Bot API ===
    // Используем getWebAppData для проверки подписи
    const verifyResp = await fetch(
      `https://api.telegram.org/bot${botToken}/getWebAppData`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ init_data: initData }),
      }
    )

    const verifyText = await verifyResp.text()
    let verifyData: { ok: boolean; result?: string; description?: string }

    try {
      verifyData = JSON.parse(verifyText)
    } catch {
      return new Response(JSON.stringify({ error: 'Telegram API error', detail: verifyText.substring(0, 200) }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    if (!verifyData.ok) {
      console.error('[auth] Telegram API error:', verifyData)
      return new Response(JSON.stringify({ error: 'Telegram verification failed', detail: verifyData.description }), {
        status: 401,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    // Извлекаем user из init_data
    const params = new URLSearchParams(verifyData.result)
    const userJson = params.get('user')

    let userObj: { id: string; first_name?: string; last_name?: string; username?: string; photo_url?: string } | null = null
    if (userJson) {
      try {
        userObj = JSON.parse(userJson)
      } catch { /* ignore */ }
    }

    const userId = userObj?.id || params.get('id') || ''
    if (!userId) {
      return new Response(JSON.stringify({ error: 'Missing user id' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    const userFirstName = userObj?.first_name || params.get('first_name') || ''
    const userLastName = userObj?.last_name || params.get('last_name') || ''
    const userUsername = userObj?.username || params.get('username') || ''
    const userPhotoUrl = userObj?.photo_url || params.get('photo_url') || ''
    const startParam = params.get('start_param') || undefined

    // === Записываем/обновляем пользователя в Supabase ===
    const supabaseUrl = Deno.env.get('DB_URL') || ''
    const supabaseKey = Deno.env.get('DB_KEY') || ''

    if (!supabaseUrl || !supabaseKey) {
      return new Response(JSON.stringify({ error: 'Database credentials missing' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    const resp = await fetch(`${supabaseUrl}/rest/v1/users`, {
      method: 'POST',
      headers: {
        'apikey': supabaseKey,
        'Authorization': `Bearer ${supabaseKey}`,
        'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-upsert',
      },
      body: JSON.stringify({
        platform,
        external_id: userId,
        username: userUsername || null,
        first_name: userFirstName || null,
        last_name: userLastName || null,
        photo_url: userPhotoUrl || null,
      }),
    })

    if (!resp.ok) {
      const errText = await resp.text()
      console.error('[auth] upsert failed:', resp.status, errText.substring(0, 300))
      return new Response(JSON.stringify({ error: 'User upsert failed', detail: errText.substring(0, 200) }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    let user: any
    try {
      user = await resp.json()
    } catch {
      return new Response(JSON.stringify({ error: 'Parse error' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    // === Возвращаем данные пользователя ===
    return new Response(JSON.stringify({
      user_id: user.id,
      external_id: userId,
      platform,
      username: user.username || userUsername || null,
      first_name: user.first_name || userFirstName || null,
      last_name: user.last_name || userLastName || null,
      photo_url: user.photo_url || userPhotoUrl || null,
      is_admin: user.role === 'admin',
      start_param: startParam,
      mini_app_url: Deno.env.get('MINI_APP_URL') || '',
    }), {
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    })
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error)
    console.error('Auth error:', errMsg)
    return new Response(JSON.stringify({ error: 'Internal server error', detail: errMsg.substring(0, 200) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    })
  }
})
