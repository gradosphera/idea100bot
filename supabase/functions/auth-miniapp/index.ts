// Edge Function: auth-miniapp
// Принимает initData от Telegram или MAX, проверяет подпись, авторизует пользователя.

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
    const { initData, platform }: { initData: string; platform: 'telegram' | 'max' } = await req.json()

    if (!initData || !platform) {
      return new Response(JSON.stringify({ error: 'Missing initData or platform' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    // Проверяем подпись HMAC-SHA256
    const botToken = platform === 'telegram'
      ? Deno.env.get('TELEGRAM_BOT_TOKEN') || ''
      : Deno.env.get('MAX_BOT_TOKEN') || ''

    console.log('[auth] botToken length:', botToken.length)
    console.log('[auth] TELEGRAM_BOT_TOKEN env:', Deno.env.get('TELEGRAM_BOT_TOKEN') ? 'SET' : 'NOT SET')
    console.log('[auth] DB_URL env:', Deno.env.get('DB_URL') ? 'SET' : 'NOT SET')
    console.log('[auth] DB_KEY env:', Deno.env.get('DB_KEY') ? 'SET' : 'NOT SET')

    const parsedData = new URLSearchParams(initData)
    const hash = parsedData.get('hash') || ''
    parsedData.delete('hash')

    // Сортируем параметры и формируем data for check string
    const sortedEntries = [...parsedData.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    const dataCheckStr = sortedEntries
      .map(([key, value]) => `${key}=${value}`)
      .join('\n')

    console.log('[auth] dataCheckStr:', dataCheckStr)
    console.log('[auth] hash from client:', hash)

    // Вычисляем HMAC-SHA256
    // Ключ = SHA256("WebAppData") + SHA256(botToken)
    const webAppDataHash = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode('WebAppData'),
    )
    const botTokenHash = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(botToken),
    )
    const keyData = new Uint8Array([...new Uint8Array(webAppDataHash), ...new Uint8Array(botTokenHash)])

    console.log('[auth] keyData length:', keyData.length)

    const mac = await crypto.subtle.importKey('raw', keyData, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    const computedHash = await crypto.subtle.sign('HMAC', mac, new TextEncoder().encode(dataCheckStr))
    const computedHashStr = [...new Uint8Array(computedHash)]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')

    console.log('[auth] computedHash:', computedHashStr)
    console.log('[auth] client hash:', hash)

    if (computedHashStr !== hash) {
      return new Response(JSON.stringify({ error: 'Invalid initData signature', computed: computedHashStr, client: hash }), {
        status: 401,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    // Извлекаем данные пользователя
    // Telegram может передавать user как JSON-строку или развёрнутые поля
    const userField = parsedData.get('user')
    let userObj: any = null

    if (userField) {
      try {
        userObj = JSON.parse(userField)
      } catch {
        // Не JSON, пробуем как plain text
      }
    }

    const userId = userObj?.id || parsedData.get('id') || parsedData.get('user_id')
    if (!userId) {
      return new Response(JSON.stringify({ error: 'Missing user id', userField: userField?.substring(0, 100) }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    const userFirstName = userObj?.first_name || parsedData.get('first_name') || ''
    const userLastName = userObj?.last_name || parsedData.get('last_name') || ''
    const userUsername = userObj?.username || parsedData.get('username') || ''
    const userPhotoUrl = userObj?.photo_url || parsedData.get('photo_url') || ''
    const startParam = parsedData.get('start_param') || undefined

    // Подключаемся к Supabase REST API
    const supabaseUrl = Deno.env.get('DB_URL') || ''
    const supabaseKey = Deno.env.get('DB_KEY') || ''

    if (!supabaseUrl || !supabaseKey) {
      return new Response(JSON.stringify({ error: 'Database credentials missing' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    const restUrl = `${supabaseUrl}/rest/v1/users`
    console.log('[auth] REST URL:', restUrl)

    let userResp
    try {
      userResp = await fetch(restUrl, {
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
          'Prefer': 'resolution=merge-upsert',
        },
        method: 'POST',
        body: JSON.stringify({
          platform,
          external_id: userId,
          username: userUsername || null,
          first_name: userFirstName || null,
          last_name: userLastName || null,
          photo_url: userPhotoUrl || null,
        }),
      })
    } catch (fetchErr) {
      console.error('[auth] fetch failed:', fetchErr)
      return new Response(JSON.stringify({ error: 'Database connection failed', detail: String(fetchErr) }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    const userRespText = await userResp.text()
    console.log('[auth] userResp status:', userResp.status, 'body:', userRespText.substring(0, 500))

    if (!userResp.ok) {
      return new Response(JSON.stringify({ error: 'User upsert failed', detail: userRespText.substring(0, 500) }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    let user: any
    try {
      user = JSON.parse(userRespText)
    } catch {
      return new Response(JSON.stringify({ error: 'Failed to parse user response', detail: userRespText.substring(0, 200) }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    // Проверяем, является ли пользователь админом
    const adminIdsStr = Deno.env.get('ADMIN_IDS') || ''
    const adminIds = adminIdsStr.split(',').map((id) => id.trim())
    const isAdmin = adminIds.includes(userId) || (user.role === 'admin')

    // Возвращаем данные пользователя (без sensitive полей)
    return new Response(JSON.stringify({
      user_id: user.id,
      external_id: userId,
      platform,
      username: user.username || userUsername || null,
      first_name: user.first_name || userFirstName || null,
      last_name: user.last_name || userLastName || null,
      photo_url: user.photo_url || userPhotoUrl || null,
      is_admin: isAdmin,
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
