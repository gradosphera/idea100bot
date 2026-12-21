// Edge Function: verify-and-act
// Принимает initData от Telegram или MAX, проверяет подпись, выполняет действие.
// Действия: upsert_user, create_initiative, toggle_vote, add_comment, link_wallet

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, authorization',
}

async function handleOptions() {
  return new Response(null, { headers: corsHeaders })
}

async function handlePOST(req: Request) {
  const { initData, platform, action, payload }: {
    initData: string
    platform: 'telegram' | 'max'
    action: 'upsert_user' | 'create_initiative' | 'toggle_vote' | 'add_comment' | 'link_wallet'
    payload?: Record<string, unknown>
  } = await req.json()

  if (!initData || !platform || !action) {
    return new Response(JSON.stringify({ error: 'Missing initData, platform, or action' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    })
  }

  // --- HMAC-SHA256 верификация ---
  const botToken = platform === 'telegram'
    ? Deno.env.get('TELEGRAM_BOT_TOKEN') || ''
    : Deno.env.get('MAX_BOT_TOKEN') || ''

  const parsedData = new URLSearchParams(initData)
  const hash = parsedData.get('hash') || ''
  parsedData.delete('hash')

  const dataCheckStr = [...parsedData.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n')

  const keyData = new TextEncoder().encode('WebAppData').concat(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(botToken)),
  )
  const mac = await crypto.subtle.importKey(
    'raw', keyData, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  )
  const computedHash = await crypto.subtle.sign('HMAC', mac, new TextEncoder().encode(dataCheckStr))
  const computedHashStr = [...new Uint8Array(computedHash)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')

  if (computedHashStr !== hash) {
    return new Response(JSON.stringify({ error: 'Invalid initData signature' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    })
  }

  // Извлекаем данные пользователя
  const userId = parsedData.get('user_id') || parsedData.get('user') || ''
  const userFirstName = parsedData.get('user_first_name') || ''
  const userLastName = parsedData.get('user_last_name') || ''
  const userUsername = parsedData.get('user_username') || ''
  const userPhotoUrl = parsedData.get('user_photo_url') || ''

  if (!userId) {
    return new Response(JSON.stringify({ error: 'Missing user id' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    })
  }

  const userKey = `${platform}:${userId}`

  // Подключаемся к Supabase через service_role
  const supabaseUrl = Deno.env.get('SUPABASE_URL') || ''
  const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  const supabaseHeaders = {
    'apikey': supabaseKey,
    'Authorization': `Bearer ${supabaseKey}`,
    'Content-Type': 'application/json',
  }

  // --- Выполнение действия ---
  try {
    switch (action) {
      case 'upsert_user': {
        const { data, error } = await supabaseFetch(
          `${supabaseUrl}/rest/v1/bot_users`,
          { ...supabaseHeaders, 'Prefer': 'resolution=merge-upsert' },
          'POST',
          {
            user_key: userKey,
            platform,
            external_id: userId,
            first_name: userFirstName || null,
            last_name: userLastName || null,
            username: userUsername || null,
          },
        )
        if (error) throw error
        return new Response(JSON.stringify({ user_key: userKey }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        })
      }

      case 'create_initiative': {
        const {
          track,
          title,
          location_audience,
          expected_result,
          target_quarter_start,
          target_quarter_end,
        } = payload as {
          track: string
          title: string
          location_audience: string
          expected_result?: string | null
          target_quarter_start?: number | null
          target_quarter_end?: number | null
        }

        if (!track || !title || !location_audience) {
          return new Response(JSON.stringify({ error: 'Missing required fields' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders },
          })
        }

        const { data, error } = await supabaseFetch(
          `${supabaseUrl}/rest/v1/initiatives`,
          supabaseHeaders,
          'POST',
          {
            track,
            title,
            location_audience,
            expected_result: expected_result || null,
            target_quarter_start: target_quarter_start || null,
            target_quarter_end: target_quarter_end || null,
            user_id: userKey,
            platform,
            author_name: `${userFirstName} ${userLastName}`.trim() || null,
            stage: 'post_forum',
            moderator_status: 'approved',
            external_uid: crypto.randomUUID(),
          },
        )
        if (error) throw error
        return new Response(JSON.stringify({ initiative_id: (data as unknown[])[0]?.id }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        })
      }

      case 'toggle_vote': {
        const { initiative_id } = payload as { initiative_id: number }
        if (!initiative_id) {
          return new Response(JSON.stringify({ error: 'Missing initiative_id' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders },
          })
        }

        const tonWallet = (payload as Record<string, unknown>).ton_wallet as string | undefined

        // Проверяем существующий голос
        const { data: existing } = await supabaseFetch(
          `${supabaseUrl}/rest/v1/initiative_votes`,
          supabaseHeaders,
          'GET',
          undefined,
          { initiative_id: String(initiative_id), voter_key: userKey },
        )

        if (existing && (existing as unknown[]).length > 0) {
          // Удаляем
          const vote = (existing as unknown[])[0] as { id: string }
          await supabaseFetch(
            `${supabaseUrl}/rest/v1/initiative_votes?id.eq.${vote.id}`,
            supabaseHeaders,
            'DELETE',
          )
        } else {
          // Создаём
          await supabaseFetch(
            `${supabaseUrl}/rest/v1/initiative_votes`,
            supabaseHeaders,
            'POST',
            {
              initiative_id,
              voter_key: userKey,
              platform,
              ton_wallet: tonWallet || null,
            },
          )
        }

        return new Response(JSON.stringify({ success: true }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        })
      }

      case 'add_comment': {
        const { initiative_id, body } = payload as { initiative_id: number; body: string }
        if (!initiative_id || !body) {
          return new Response(JSON.stringify({ error: 'Missing initiative_id or body' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders },
          })
        }

        await supabaseFetch(
          `${supabaseUrl}/rest/v1/initiative_comments`,
          supabaseHeaders,
          'POST',
          {
            initiative_id,
            author_key: userKey,
            author_name: `${userFirstName} ${userLastName}`.trim() || userUsername || 'Аноним',
            platform,
            body,
            is_official: false,
          },
        )

        return new Response(JSON.stringify({ success: true }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        })
      }

      case 'link_wallet': {
        const { wallet_address } = payload as { wallet_address: string }
        if (!wallet_address) {
          return new Response(JSON.stringify({ error: 'Missing wallet_address' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders },
          })
        }

        // Обновляем кошелёк в bot_users
        await supabaseFetch(
          `${supabaseUrl}/rest/v1/bot_users?user_key=eq.${userKey}`,
          { ...supabaseHeaders, 'Prefer': 'resolution=merge-upsert' },
          'PATCH',
          { ton_wallet: wallet_address },
        )

        // Обновляем кошельки во всех инициативах пользователя
        await supabaseFetch(
          `${supabaseUrl}/rest/v1/initiatives?user_id=eq.${userKey}`,
          { ...supabaseHeaders, 'Prefer': 'resolution=merge-upsert' },
          'PATCH',
          { ton_wallet: wallet_address, reward_status: 'eligible' },
        )

        return new Response(JSON.stringify({ success: true }), {
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        })
      }

      default:
        return new Response(JSON.stringify({ error: `Unknown action: ${action}` }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        })
    }
  } catch (error) {
    console.error(`Action ${action} error:`, error)
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    })
  }
}

// --- Helper: Supabase REST fetch ---
async function supabaseFetch(
  url: string,
  headers: Record<string, string>,
  method: string,
  body?: unknown,
  params?: Record<string, string>,
): Promise<{ data: unknown; error: string | null }> {
  try {
    const qs = params ? '?' + new URLSearchParams(params).toString() : ''
    const opts: RequestInit = { method, headers }
    if (body && method !== 'GET' && method !== 'DELETE') {
      opts.body = JSON.stringify(body)
    }
    const res = await fetch(url + qs, opts)
    if (!res.ok) {
      const text = await res.text()
      return { data: null, error: text }
    }
    const data = await res.json()
    return { data, error: null }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Unknown error' }
  }
}

// --- Handler ---
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return handleOptions()
  if (req.method === 'POST') return handlePOST(req)
  return new Response('Method not allowed', { status: 405, headers: corsHeaders })
})
