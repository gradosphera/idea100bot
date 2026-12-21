// Edge Function: notify-user
// Отправляет русскоязычное уведомление автору в Telegram или MAX.
// Вызывается через Database Webhook при добавлении комментария или смене статуса поста.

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
    const payload = await req.json()
    // Формат payload от Database Webhook:
    // { schema: 'public', table: 'comments' | 'posts', record: {...}, old_record: {...} }
    const { record, old_record } = payload

    if (!record) {
      return new Response(JSON.stringify({ error: 'Missing record' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') || ''
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
    const tgBotToken = Deno.env.get('TELEGRAM_BOT_TOKEN') || ''
    const maxBotToken = Deno.env.get('MAX_BOT_TOKEN') || ''

    // Определяем тип уведомления
    let title = ''
    let message = ''

    if (payload.table === 'comments') {
      // Новый комментарий к посту
      title = 'Новый комментарий'
      const authorName = record.author_name || 'Пользователь'
      const body = (record.body || '').slice(0, 200)
      message = `${authorName} прокомментировал(а) ваш пост:\n\n${body}`
    } else if (payload.table === 'posts') {
      // Смена статуса поста
      const newStatus = record.status
      const oldStatus = old_record?.status
      if (newStatus !== oldStatus) {
        const statusLabels: Record<string, string> = {
          open: 'открыт',
          in_progress: 'в работе',
          done: 'завершён',
          declined: 'отклонён',
        }
        title = 'Статус вашего поста изменён'
        message = `Ваш пост «${record.title}» теперь имеет статус: ${statusLabels[newStatus] || newStatus}`
      }
    }

    if (!message) {
      return new Response(JSON.stringify({ ok: true }), {
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    // Получаем данные получателя
    const userRes = await fetch(`${supabaseUrl}/rest/v1/users?id=eq.${record.author_id}`, {
      headers: {
        'apikey': supabaseKey,
        'Authorization': `Bearer ${supabaseKey}`,
      },
    })
    const users = await userRes.json()
    const user = users?.[0]

    if (!user) {
      return new Response(JSON.stringify({ error: 'User not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    // Отправляем уведомление
    const botToken = user.platform === 'max' ? maxBotToken : tgBotToken
    const apiUrl = user.platform === 'max'
      ? `https://max.ru/api/v1/bot${maxBotToken}/sendMessage`
      : `https://api.telegram.org/bot${tgBotToken}/sendMessage`

    const sendRes = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: user.external_id,
        text: message,
        parse_mode: 'HTML',
      }),
    })

    if (!sendRes.ok) {
      console.error('Failed to send notification:', await sendRes.text())
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    })
  } catch (error) {
    console.error('Notify error:', error)
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    })
  }
})
