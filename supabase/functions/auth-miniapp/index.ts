// Edge Function: auth-miniapp (v25)
// Принимает initData от Telegram, проверяет подпись HMAC-SHA256, авторизует пользователя.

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

    // === 1. Парсим initData как URL-encoded строку ===
    // Telegram передаёт: key1=value1&key2=value2&hash=abc123
    // Значения URL-encoded — для HMAC нужны именно ENCODED значения!

    console.log('[auth] raw initData (first 300):', initData.substring(0, 300))

    // Извлекаем hash/signature (Telegram использует 'signature' в новых версиях SDK)
    const hashMatch = initData.match(/&(?:hash|signature)=([a-zA-Z0-9_=-]+)/)
    const hash = hashMatch ? hashMatch[1] : ''

    // Убираем hash/signature из строки
    const paramsStr = initData.replace(/&(?:hash|signature)=[a-zA-Z0-9_=-]+/, '')

    // Разбиваем на пары key=value (значения остаются URL-encoded!)
    const params: [string, string][] = []
    for (const pair of paramsStr.split('&')) {
      const eqIdx = pair.indexOf('=')
      if (eqIdx > 0) {
        const key = pair.substring(0, eqIdx)
        const value = pair.substring(eqIdx + 1)
        params.push([key, value])
      }
    }

    // Сортируем по key (lexicographic)
    params.sort((a, b) => a[0].localeCompare(b[0]))

    console.log('[auth] paramsStr (first 200):', paramsStr.substring(0, 200))
    console.log('[auth] paramsStr length:', paramsStr.length)

    // Формируем dataCheckStr: key=value\nkey=value
    // ВАЖНО: value — это URL-encoded строка, НЕ декодируем!
    const dataCheckStr = params.map(([k, v]) => `${k}=${v}`).join('\n')

    console.log('[auth] dataCheckStr (first 200):', dataCheckStr.substring(0, 200))
    console.log('[auth] hash from client:', hash)
    console.log('[auth] dataCheckStr length:', dataCheckStr.length)
    console.log('[auth] dataCheckStr hex (first 100 bytes):', [...new TextEncoder().encode(dataCheckStr.substring(0, 100))].map(b => b.toString(16).padStart(2, '0')).join(' '))
    console.log('[auth] botToken length:', botToken.length)
    console.log('[auth] botToken starts with:', botToken.substring(0, 10))
    console.log('[auth] params count:', params.length)
    console.log('[auth] first 3 params:', params.slice(0, 3))

    // === 2. Проверяем HMAC-SHA256/SHA512 ===
    // Telegram использует два формата:
    // - hash: hex (64 символа) — HMAC-SHA256 с \n разделителем
    // - signature: base64url (86 символов) — HMAC-SHA512 с & разделителем
    // spec: https://core.telegram.org/bots/webapps#initializing-mini-apps

    // Определяем тип подписи
    const isSignature = hash.length > 64
    const hashAlgo = isSignature ? 'SHA-512' : 'SHA-256'

    // Ключ: HMAC-SHA256(key="WebAppData", msg=SHA256(bot_token))
    const botTokenHashBuf = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(botToken),
    )
    const webAppDataBytes = new TextEncoder().encode('WebAppData')

    const hmacKey256 = await crypto.subtle.importKey(
      'raw', webAppDataBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
    )
    const secretKeyBuf = await crypto.subtle.sign(
      'HMAC', hmacKey256, botTokenHashBuf
    )

    // Для signature используем & разделитель, для hash — \n
    // Значения декодируем, JSON перекодируем без escape
    const checkStr = isSignature
      ? params.map(([k, v]) => {
          const decoded = decodeURIComponent(v)
          // Если значение — JSON, перекодируем без escape
          try {
            if (decoded.startsWith('{') && decoded.endsWith('}')) {
              const obj = JSON.parse(decoded)
              // Перекодируем JSON без escape символов
              const jsonStr = JSON.stringify(obj)
                .replace(/\\\//g, '/')
                .replace(/\\"/g, '"')
              return `${k}=${jsonStr}`
            }
          } catch { /* ignore */ }
          return `${k}=${decoded}`
        }).join('&')
      : params.map(([k, v]) => `${k}=${v}`).join('\n')

    const hmacKey = await crypto.subtle.importKey(
      'raw', secretKeyBuf, { name: 'HMAC', hash: hashAlgo }, false, ['sign']
    )

    const computedBuf = await crypto.subtle.sign(
      'HMAC', hmacKey, new TextEncoder().encode(checkStr)
    )

    let computedHashStr: string
    if (isSignature) {
      computedHashStr = btoa(String.fromCharCode(...new Uint8Array(computedBuf)))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')
    } else {
      computedHashStr = [...new Uint8Array(computedBuf)]
        .map(b => b.toString(16).padStart(2, '0'))
        .join('')
    }

    console.log('[auth] computed:', computedHashStr)
    console.log('[auth] client:  ', hash)
    console.log('[auth] match:', computedHashStr === hash)
    console.log('[auth] algo:', hashAlgo, 'isSignature:', isSignature)
    console.log('[auth] checkStr raw (first 200):', JSON.stringify(checkStr.substring(0, 200)))

    if (computedHashStr !== hash) {
      // Возвращаем детали для отладки
      return new Response(JSON.stringify({
        error: 'Invalid initData signature',
        computed: computedHashStr,
        client: hash,
        checkStr: checkStr.substring(0, 500),
        paramsCount: params.length,
        firstParams: params.slice(0, 5),
      }), {
        status: 401,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    // === 3. Извлекаем данные пользователя ===
    // Создаём URLSearchParams из параметров (без hash) — для удобства парсинга
    const urlParams = new URLSearchParams(params.map(([k, v]) => [k, v]).join('&'))
    const userJson = urlParams.get('user')
    let userObj: { id: string; first_name?: string; last_name?: string; username?: string; photo_url?: string } | null = null

    if (userJson) {
      try {
        userObj = JSON.parse(userJson)
      } catch { /* ignore */ }
    }

    const userId = userObj?.id || urlParams.get('id') || ''
    if (!userId) {
      return new Response(JSON.stringify({ error: 'Missing user id' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    const userFirstName = userObj?.first_name || urlParams.get('first_name') || ''
    const userLastName = userObj?.last_name || urlParams.get('last_name') || ''
    const userUsername = userObj?.username || urlParams.get('username') || ''
    const userPhotoUrl = userObj?.photo_url || urlParams.get('photo_url') || ''
    const startParam = urlParams.get('start_param') || undefined

    // === 4. Записываем/обновляем пользователя в Supabase ===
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

    // === 5. Возвращаем данные пользователя ===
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
