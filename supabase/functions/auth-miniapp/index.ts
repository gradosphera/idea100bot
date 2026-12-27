// Edge Function: auth-miniapp
// Авторизация через Telegram WebApp initData
// Аватары скачиваются через Telegram Bot API и сохраняются как base64 (JPEG)

const FETCH_TIMEOUT_MS = 8000

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Fetch timed out after ${ms}ms`)), ms)
    promise.then((v) => { clearTimeout(timer); resolve(v) }).catch((e) => { clearTimeout(timer); reject(e) })
  })
}

/**
 * Скачивает аватар через Telegram Bot API и конвертирует в base64 (JPEG 128x128).
 * Bot API возвращает реальные фото, а не SVG-заглушки.
 */
async function fetchAvatarBase64(botToken: string, userId: string): Promise<string | null> {
  if (!botToken || !userId) return null
  try {
    console.log('[avatar] fetching via Bot API for user:', userId)
    
    // Получаем файл фото через Bot API
    const fileResp = await withTimeout(
      fetch(`https://api.telegram.org/bot${botToken}/getUserProfilePhotos?user_id=${userId}&limit=1`, {
        method: 'GET',
      }),
      FETCH_TIMEOUT_MS
    )

    if (!fileResp.ok) {
      console.warn('[avatar] Bot API getUserProfilePhotos failed:', fileResp.status)
      return null
    }

    const fileData = await fileResp.json()
    
    if (!fileData.ok || !fileData.result?.photos?.[0]?.[0]) {
      console.log('[avatar] no photo found for user:', userId)
      return null
    }

    const fileId = fileData.result.photos[0][0].file_id
    console.log('[avatar] file_id:', fileId)

    // Получаем URL файла
    const fileUrlResp = await withTimeout(
      fetch(`https://api.telegram.org/bot${botToken}/getFile?file_id=${fileId}`, {
        method: 'GET',
      }),
      FETCH_TIMEOUT_MS
    )

    if (!fileUrlResp.ok) {
      console.warn('[avatar] Bot API getFile failed:', fileUrlResp.status)
      return null
    }

    const fileUrlData = await fileUrlResp.json()
    if (!fileUrlData.ok || !fileUrlData.result?.file_path) {
      console.warn('[avatar] no file_path in response')
      return null
    }

    const fileUrl = `https://api.telegram.org/file/bot${botToken}/${fileUrlData.result.file_path}`
    console.log('[avatar] downloading from:', fileUrl)

    // Скачиваем файл
    const downloadResp = await withTimeout(
      fetch(fileUrl, {
        headers: { 'User-Agent': 'MtongaBot/1.0' },
      }),
      FETCH_TIMEOUT_MS
    )

    if (!downloadResp.ok) {
      console.warn('[avatar] download failed:', downloadResp.status)
      return null
    }

    const blob = await downloadResp.blob()
    console.log('[avatar] blob size:', blob.size, 'type:', blob.type)

    // Конвертируем в JPEG через OffscreenCanvas
    const canvas = new OffscreenCanvas(128, 128)
    const ctx = canvas.getContext('2d')
    if (!ctx) return null

    const imgBuffer = await blob.arrayBuffer()
    const img = await createImageBitmap(new Blob([imgBuffer], { type: blob.type }))

    ctx.clearRect(0, 0, 128, 128)
    ctx.drawImage(img, 0, 0, 128, 128)
    img.close()

    const dataUrl = canvas.toDataURL('image/jpeg', 0.7)
    console.log('[avatar] JPEG base64 length:', dataUrl.length)
    return dataUrl
  } catch (err) {
    console.warn('[avatar] error:', err instanceof Error ? err.message : String(err))
    return null
  }
}

/**
 * Генерирует SVG-аватар с инициалами и возвращает как base64.
 * Цвет фона зависит от имени пользователя (детерминированный).
 */
function generateInitialsAvatar(name: string): string {
  // Детерминированный цвет из имени
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }
  const hue = Math.abs(hash) % 360
  const bg = `hsl(${hue}, 65%, 55%)`
  const fg = `hsl(${hue}, 65%, 95%)`

  const initial = (name.trim().charAt(0) || '?').toUpperCase()
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
      <rect width="128" height="128" fill="${bg}" rx="64"/>
      <text x="64" y="80" text-anchor="middle" font-family="system-ui,sans-serif" font-size="56" font-weight="700" fill="${fg}">${initial}</text>
    </svg>`

  const encoder = new TextEncoder()
  const svgBytes = encoder.encode(svg)
  const b64 = btoa(String.fromCharCode(...svgBytes))
  return `data:image/svg+xml;base64,${b64}`
}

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

    // === Парсим initData ===
    const params = new URLSearchParams(initData)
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

    // === DB credentials ===
    const supabaseUrl = Deno.env.get('DB_URL') || ''
    const supabaseKey = Deno.env.get('DB_KEY') || ''
    const telegramBotToken = Deno.env.get('TELEGRAM_BOT_TOKEN') || ''

    if (!supabaseUrl || !supabaseKey) {
      return new Response(JSON.stringify({ error: 'Database credentials missing' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    // === Скачиваем аватар через Bot API (только для Telegram) ===
    let userPhotoBase64: string | null = null
    if (platform === 'telegram' && telegramBotToken) {
      userPhotoBase64 = await fetchAvatarBase64(telegramBotToken, userId)
    }

    // Если Bot API не вернул фото — генерируем аватар с инициалами
    if (!userPhotoBase64) {
      userPhotoBase64 = generateInitialsAvatar(userFirstName || 'U')
      console.log('[auth] generated initials avatar, length:', userPhotoBase64.length)
    } else {
      console.log('[auth] downloaded avatar via Bot API, length:', userPhotoBase64.length)
    }

    // === Записываем/обновляем пользователя в Supabase ===
    let user: any

    // Сначала ищем существующего пользователя
    const getResp = await withTimeout(
      fetch(
        `${supabaseUrl}/rest/v1/users?platform=eq.${platform}&external_id=eq.${userId}&select=*`,
        {
          method: 'GET',
          headers: {
            'apikey': supabaseKey,
            'Authorization': `Bearer ${supabaseKey}`,
          },
        }
      ),
      FETCH_TIMEOUT_MS
    )

    if (getResp.ok) {
      const users = await getResp.json()
      if (users.length > 0) {
        // Обновляем существующего
        const existingUser = users[0]
        const updateResp = await withTimeout(
          fetch(
            `${supabaseUrl}/rest/v1/users?id=eq.${existingUser.id}`,
            {
              method: 'PATCH',
              headers: {
                'apikey': supabaseKey,
                'Authorization': `Bearer ${supabaseKey}`,
                'Content-Type': 'application/json',
                'Prefer': 'return=representation',
              },
              body: JSON.stringify({
                username: userUsername || null,
                first_name: userFirstName || null,
                last_name: userLastName || null,
                photo_base64: userPhotoBase64,
              }),
            }
          ),
          FETCH_TIMEOUT_MS
        )
        if (updateResp.ok) {
          const updated = await updateResp.json()
          user = Array.isArray(updated) ? updated[0] : updated
        } else {
          user = existingUser
        }
      }
    }

    // Если не нашли — создаём нового
    if (!user) {
      const createResp = await withTimeout(
        fetch(`${supabaseUrl}/rest/v1/users`, {
          method: 'POST',
          headers: {
            'apikey': supabaseKey,
            'Authorization': `Bearer ${supabaseKey}`,
            'Content-Type': 'application/json',
            'Prefer': 'return=representation',
          },
          body: JSON.stringify({
            platform,
            external_id: userId,
            username: userUsername || null,
            first_name: userFirstName || null,
            last_name: userLastName || null,
            photo_base64: userPhotoBase64,
          }),
        }),
        FETCH_TIMEOUT_MS
      )

      if (!createResp.ok) {
        const errText = await createResp.text()
        console.error('[auth] create failed:', createResp.status, errText.substring(0, 300))
        return new Response(JSON.stringify({ error: 'User creation failed', detail: errText.substring(0, 200) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        })
      }
      const created = await createResp.json()
      user = Array.isArray(created) ? created[0] : created
    }

    // === Возвращаем данные пользователя ===
    return new Response(JSON.stringify({
      user_id: user.id,
      external_id: userId,
      platform,
      username: user.username || userUsername || null,
      first_name: user.first_name || userFirstName || null,
      last_name: user.last_name || userLastName || null,
      photo_url: userPhotoUrl || null,
      photo_base64: user.photo_base64 || userPhotoBase64,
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
