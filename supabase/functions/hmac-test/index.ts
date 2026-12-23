// Edge Function: hmac-test
// Принимает initData и bot_token, вычисляет HMAC и возвращает результат

Deno.serve(async (req: Request) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type',
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const body = await req.text()
    const { initData, bot_token }: { initData: string; bot_token: string } = JSON.parse(body)

    // Извлекаем hash
    const hashIdx = initData.lastIndexOf('&hash=')
    if (hashIdx === -1) {
      return new Response(JSON.stringify({ error: 'No hash found' }), {
        status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    const client_hash = initData.substring(hashIdx + 6)
    const params_str = initData.substring(0, hashIdx)

    // Парсим параметры
    const params: [string, string][] = []
    for (const pair of params_str.split('&')) {
      const eqIdx = pair.indexOf('=')
      if (eqIdx > 0) {
        const key = pair.substring(0, eqIdx)
        const value = pair.substring(eqIdx + 1)
        params.push([key, value])
      }
    }

    // Сортируем
    params.sort((a, b) => a[0].localeCompare(b[0]))

    // Формируем dataCheckStr
    const dataCheckStr = params.map(([k, v]) => `${k}=${v}`).join('\n')

    console.log('[hmac] dataCheckStr (first 300):', dataCheckStr.substring(0, 300))
    console.log('[hmac] dataCheckStr hex (first 100 bytes):', [...new TextEncoder().encode(dataCheckStr.substring(0, 100))].map(b => b.toString(16).padStart(2, '0')).join(' '))
    console.log('[hmac] bot_token length:', bot_token.length)
    console.log('[hmac] bot_token starts with:', bot_token.substring(0, 10))

    // Вычисляем HMAC
    const webAppDataBytes = new TextEncoder().encode('WebAppData')
    const botTokenHashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(bot_token))

    const keyData = new Uint8Array(webAppDataBytes.length + botTokenHashBuf.byteLength)
    keyData.set(webAppDataBytes, 0)
    keyData.set(new Uint8Array(botTokenHashBuf), webAppDataBytes.length)

    const hmacKey = await crypto.subtle.importKey(
      'raw', keyData, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
    )

    const computedHashBuf = await crypto.subtle.sign('HMAC', hmacKey, new TextEncoder().encode(dataCheckStr))
    const computedHashStr = [...new Uint8Array(computedHashBuf)]
      .map(b => b.toString(16).padStart(2, '0'))
      .join('')

    console.log('[hmac] computed:', computedHashStr)
    console.log('[hmac] client:  ', client_hash)
    console.log('[hmac] match:', computedHashStr === client_hash)

    return new Response(JSON.stringify({
      dataCheckStr: dataCheckStr.substring(0, 500),
      dataCheckStrLength: dataCheckStr.length,
      computedHash: computedHashStr,
      clientHash: client_hash,
      match: computedHashStr === client_hash,
      paramsCount: params.length,
      firstParams: params.slice(0, 5),
      keyHex: [...keyData].map(b => b.toString(16).padStart(2, '0')).join(' '),
    }), {
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    })
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error)
    console.error('HMAC test error:', errMsg)
    return new Response(JSON.stringify({ error: errMsg }), {
      status: 500, headers: { 'Content-Type': 'application/json', ...corsHeaders },
    })
  }
})
