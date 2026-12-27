// Edge Function: auth-miniapp
// Авторизация через Telegram WebApp initData (доверяем initDataUnsafe от SDK)

const FETCH_TIMEOUT_MS = 8000

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Fetch timed out after ${ms}ms`)), ms)
    promise.then((v) => { clearTimeout(timer); resolve(v) }).catch((e) => { clearTimeout(timer); reject(e) })
  })
}

/**
 * Скачивает аватар через download-avatar Edge Function и возвращает base64.
 */
async function fetchAvatarBase64(photoUrl: string, supabaseUrl: string, supabaseKey: string): Promise<string | null> {
  if (!photoUrl) return null
  try {
    const resp = await withTimeout(
      fetch(`${supabaseUrl}/functions/v1/download-avatar`, {
        method: 'POST',
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ url: photoUrl }),
      }),
      FETCH_TIMEOUT_MS
    )
    if (!resp.ok) {
      console.warn('[auth] download-avatar failed:', resp.status)
      return null
    }
    const data = await resp.json()
    return data.base64 || null
  } catch (err) {
    console.warn('[auth] download-avatar error:', err instanceof Error ? err.message : String(err))
    return null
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

    // === Парсим initData ===
    // Telegram передаёт: key1=value1&key2=value2&hash=abc123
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

    // === Записываем/обновляем пользователя в Supabase ===
    const supabaseUrl = Deno.env.get('DB_URL') || ''
    const supabaseKey = Deno.env.get('DB_KEY') || ''

    if (!supabaseUrl || !supabaseKey) {
      return new Response(JSON.stringify({ error: 'Database credentials missing' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    // Скачиваем аватар как base64 (обход CORS Telegram)
    const userPhotoBase64 = await fetchAvatarBase64(userPhotoUrl, supabaseUrl, supabaseKey)
    if (userPhotoBase64) {
      console.log('[auth] avatar downloaded, length:', userPhotoBase64.length)
    } else {
      console.log('[auth] no avatar base64, url:', userPhotoUrl || '(none)')
    }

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
                photo_url: userPhotoUrl || null,
                photo_base64: userPhotoBase64 || null,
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
        photo_url: userPhotoUrl || null,
        photo_base64: userPhotoBase64 || null,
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
      photo_url: user.photo_url || userPhotoUrl || null,
      photo_base64: user.photo_base64 || userPhotoBase64 || null,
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
