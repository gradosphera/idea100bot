// Edge Function: auth-miniapp
// Авторизация через Telegram WebApp initData
// Аватары скачиваются через Telegram Bot API и сохраняются как base64

const FETCH_TIMEOUT_MS = 12000

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Fetch timed out after ${ms}ms`)), ms)
    promise.then((v) => { clearTimeout(timer); resolve(v) }).catch((e) => { clearTimeout(timer); reject(e) })
  })
}

/**
 * Конвертирует Blob в JPEG base64 (128x128).
 * Использует createImageBitmap для совместимости с Deno edge runtime.
 */
async function blobToJpeg(blob: Blob): Promise<string | null> {
  if (!blob.size) return null
  try {
    const img = await createImageBitmap(blob)
    const canvas = new OffscreenCanvas(128, 128)
    const ctx = canvas.getContext('2d')
    if (!ctx) { img.close(); return null }
    ctx.clearRect(0, 0, 128, 128)
    ctx.drawImage(img, 0, 0, 128, 128)
    img.close()
    return canvas.toDataURL('image/jpeg', 0.7)
  } catch {
    return null
  }
}

/**
 * Скачивает аватар через Telegram Bot API и конвертирует в base64.
 * Bot API возвращает реальные фото, а не SVG-заглушки.
 */
async function fetchAvatarViaBotApi(botToken: string, userId: string): Promise<string | null> {
  if (!botToken || !userId) return null
  
  try {
    console.log('[avatar] Bot API getUserProfilePhotos for user:', userId)
    
    // Получаем список фото пользователя
    const profileResp = await withTimeout(
      fetch(`https://api.telegram.org/bot${botToken}/getUserProfilePhotos?user_id=${userId}&limit=1`),
      FETCH_TIMEOUT_MS
    )

    if (!profileResp.ok) {
      console.warn('[avatar] getUserProfilePhotos failed:', profileResp.status)
      return null
    }

    const profileData = await profileResp.json()
    
    if (!profileData.ok || !profileData.result?.photos?.[0]?.[0]) {
      console.log('[avatar] no photo found via Bot API')
      return null
    }

    const fileId = profileData.result.photos[0][0].file_id
    console.log('[avatar] file_id:', fileId)

    // Получаем URL файла
    const fileResp = await withTimeout(
      fetch(`https://api.telegram.org/bot${botToken}/getFile?file_id=${fileId}`),
      FETCH_TIMEOUT_MS
    )

    if (!fileResp.ok) {
      console.warn('[avatar] getFile failed:', fileResp.status)
      return null
    }

    const fileData = await fileResp.json()
    if (!fileData.ok || !fileData.result?.file_path) {
      console.warn('[avatar] no file_path')
      return null
    }

    // Скачиваем файл
    const fileUrl = `https://api.telegram.org/file/bot${botToken}/${fileData.result.file_path}`
    console.log('[avatar] downloading from:', fileUrl)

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

    const result = await blobToJpeg(blob)
    if (result) {
      console.log('[avatar] success, length:', result.length)
      return result
    }
  } catch (err) {
    console.warn('[avatar] Bot API error:', err instanceof Error ? err.message : String(err))
  }

  return null
}

/**
 * Генерирует SVG-аватар с инициалами и возвращает как base64.
 */
function generateInitialsAvatar(name: string): string {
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

/**
 * Скачивает аватар по URL (data URL или обычный URL) и конвертирует в base64.
 * Для маленьких изображений (< 50KB) — сохраняет оригинальный формат.
 * Для больших — сжимает через canvas до 128x128.
 */
async function fetchAndConvertAvatar(
  photoUrl: string,
  platform: 'telegram' | 'max',
): Promise<string | null> {
  if (!photoUrl) return null

  let blob: Blob

  // Если это data URL — извлекаем blob
  if (photoUrl.startsWith('data:')) {
    const res = await fetch(photoUrl)
    blob = await res.blob()
  } else {
    // Обычный URL — скачиваем
    const resp = await withTimeout(fetch(photoUrl, {
      headers: { 'User-Agent': 'MtongaBot/1.0' },
    }), FETCH_TIMEOUT_MS)
    if (!resp.ok) {
      console.warn('[avatar] fetch failed for:', photoUrl, 'status:', resp.status)
      return null
    }
    blob = await resp.blob()
  }

  console.log('[avatar] blob size:', blob.size, 'type:', blob.type, 'url:', photoUrl.substring(0, 80))

  if (!blob.size) return null

  // Для маленьких изображений (< 50KB) — сохраняем оригинальный формат
  if (blob.size < 50_000) {
    try {
      const buffer = await blob.arrayBuffer()
      const bytes = new Uint8Array(buffer)
      const b64 = btoa(String.fromCharCode(...bytes))
      const mimeType = blob.type || 'image/jpeg'
      console.log('[avatar] small image saved, size:', blob.size, 'mimeType:', mimeType)
      return `data:${mimeType};base64,${b64}`
    } catch (err) {
      console.warn('[avatar] small image btoa failed:', err instanceof Error ? err.message : String(err))
      return null
    }
  }

  // Для больших — сжимаем через canvas до 128x128
  try {
    const imgBlob = new Blob([blob], { type: blob.type || 'image/jpeg' })
    const img = await withTimeout(createImageBitmap(imgBlob), 5000)
    const canvas = new OffscreenCanvas(128, 128)
    const ctx = canvas.getContext('2d')
    if (!ctx) { img.close(); return null }
    ctx.clearRect(0, 0, 128, 128)
    ctx.drawImage(img, 0, 0, 128, 128)
    img.close()

    // Пробуем webp для MAX, затем jpeg как fallback
    let result = canvas.toDataURL('image/webp', 0.7)
    if (!result || result.length < 100) {
      console.warn('[avatar] webp failed, trying jpeg')
      result = canvas.toDataURL('image/jpeg', 0.8)
    }
    console.log('[avatar] large image compressed, result length:', result?.length)
    return result
  } catch (err) {
    console.warn('[avatar] canvas compression failed:', err instanceof Error ? err.message : String(err))
    // Fallback: возвращаем оригинальный blob как base64 без сжатия
    try {
      const buffer = await blob.arrayBuffer()
      const bytes = new Uint8Array(buffer)
      const b64 = btoa(String.fromCharCode(...bytes))
      const mimeType = blob.type || 'image/jpeg'
      console.log('[avatar] fallback: original blob as base64, size:', blob.size)
      return `data:${mimeType};base64,${b64}`
    } catch {
      return null
    }
  }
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
    console.log('[auth] request received')
    const body = await req.text()
    console.log('[auth] body length:', body.length)

    // Support both JSON and form-urlencoded bodies
    let initData: string | null = null
    let platform: string | null = null

    const contentType = req.headers.get('content-type') || ''
    if (contentType.includes('application/json')) {
      const parsed = JSON.parse(body)
      initData = parsed.initData || null
      platform = parsed.platform || null
    } else {
      // form-urlencoded (e.g. from HTML form POST or direct calls)
      const params = new URLSearchParams(body)
      initData = params.get('initData')
      platform = params.get('platform')
    }

    console.log('[auth] platform:', platform, 'initData length:', initData?.length)

    if (!initData || !platform) {
      return new Response(JSON.stringify({ error: 'Missing initData or platform' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    // Normalize platform value
    const normalizedPlatform: 'telegram' | 'max' =
      platform === 'telegram' ? 'telegram' : 'max'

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
    // Telegram: photo_url
    // MAX: avatar_url / full_avatar_url
    const userPhotoUrl = userObj?.photo_url || userObj?.avatar_url || userObj?.full_avatar_url || params.get('photo_url') || ''
    const startParam = params.get('start_param') || undefined

    // === DB credentials ===
    const supabaseUrl = Deno.env.get('DB_URL') || ''
    const supabaseKey = Deno.env.get('DB_KEY') || ''
    const telegramBotToken = Deno.env.get('TELEGRAM_BOT_TOKEN') || ''

    console.log('[auth] userId:', userId, 'firstName:', userFirstName)
    console.log('[auth] userPhotoUrl:', userPhotoUrl?.substring(0, 80) || '(none)')
    console.log('[auth] telegramBotToken set:', !!telegramBotToken)
    console.log('[auth] DB_URL set:', !!supabaseUrl)

    if (!supabaseUrl || !supabaseKey) {
      return new Response(JSON.stringify({ error: 'Database credentials missing' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    // === Скачиваем аватар ===
    console.log('[auth] starting avatar download')
    let userPhotoBase64: string | null = null

    // Telegram: скачиваем аватар через Bot API
    if (normalizedPlatform === 'telegram' && telegramBotToken && userId) {
      console.log('[auth] downloading telegram avatar via Bot API')
      userPhotoBase64 = await fetchAvatarViaBotApi(telegramBotToken, userId)
    }

    // MAX / общий fallback: скачиваем аватар по URL из initData
    if (!userPhotoBase64 && userPhotoUrl) {
      console.log('[auth] downloading MAX avatar via URL')
      userPhotoBase64 = await fetchAndConvertAvatar(userPhotoUrl, normalizedPlatform)
    }

    // Если ни один способ не сработал — генерируем аватар с инициалами
    if (!userPhotoBase64) {
      userPhotoBase64 = generateInitialsAvatar(userFirstName || 'U')
      console.log('[auth] generated initials avatar, length:', userPhotoBase64.length)
    } else {
      console.log('[auth] saved avatar, length:', userPhotoBase64.length)
    }

    // === Записываем/обновляем пользователя в Supabase ===
    console.log('[auth] avatar done, writing to DB')
    let user: any

    console.log('[auth] DB query: platform=' + normalizedPlatform + ' external_id=' + userId)
    const getResp = await withTimeout(
      fetch(
        `${supabaseUrl}/rest/v1/users?platform=eq.${normalizedPlatform}&external_id=eq.${userId}&select=*`,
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
    console.log('[auth] DB getResp status:', getResp.status)

    if (getResp.ok) {
      const users = await getResp.json()
      console.log('[auth] DB found users:', users.length)
      if (users.length > 0) {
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
            platform: normalizedPlatform,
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
      platform: normalizedPlatform,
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
