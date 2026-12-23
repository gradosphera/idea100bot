// Edge Function: debug-initdata
// Просто возвращает входящие данные для отладки

Deno.serve(async (req: Request) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type',
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  const body = await req.text()
  const { initData, platform }: { initData: string; platform: string } = JSON.parse(body)

  console.log('[debug] raw initData length:', initData.length)
  console.log('[debug] raw initData (first 500):', initData.substring(0, 500))

  // Парсим как Telegram
  const hashMatch = initData.match(/&hash=([a-f0-9]+)/)
  const hash = hashMatch ? hashMatch[1] : ''
  const paramsStr = initData.replace(/&hash=[a-f0-9]+/, '')

  console.log('[debug] paramsStr (first 500):', paramsStr.substring(0, 500))

  const params: [string, string][] = []
  for (const pair of paramsStr.split('&')) {
    const eqIdx = pair.indexOf('=')
    if (eqIdx > 0) {
      const key = pair.substring(0, eqIdx)
      const value = pair.substring(eqIdx + 1)
      params.push([key, value])
    }
  }

  params.sort((a, b) => a[0].localeCompare(b[0]))

  // Формируем dataCheckStr
  const dataCheckStr = params.map(([k, v]) => `${k}=${v}`).join('\n')

  console.log('[debug] dataCheckStr (first 500):', dataCheckStr.substring(0, 500))
  console.log('[debug] dataCheckStr length:', dataCheckStr.length)
  console.log('[debug] dataCheckStr raw (JSON):', JSON.stringify(dataCheckStr.substring(0, 200)))

  // Вычислим HMAC
  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN') || ''
  const webAppDataBytes = new TextEncoder().encode('WebAppData')
  const botTokenHashBuf = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(botToken),
  )

  const keyData = new Uint8Array(webAppDataBytes.length + botTokenHashBuf.byteLength)
  keyData.set(webAppDataBytes, 0)
  keyData.set(new Uint8Array(botTokenHashBuf), webAppDataBytes.length)

  const hmacKey = await crypto.subtle.importKey(
    'raw', keyData, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  )

  const computedHashBuf = await crypto.subtle.sign(
    'HMAC', hmacKey, new TextEncoder().encode(dataCheckStr)
  )

  const computedHashStr = [...new Uint8Array(computedHashBuf)]
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')

  console.log('[debug] computed hash:', computedHashStr)
  console.log('[debug] client hash:  ', hash)
  console.log('[debug] match:', computedHashStr === hash)

  return new Response(JSON.stringify({
    paramsStr: paramsStr.substring(0, 500),
    dataCheckStr: dataCheckStr.substring(0, 500),
    computedHash: computedHashStr,
    clientHash: hash,
    match: computedHashStr === hash,
    paramsCount: params.length,
    firstParams: params.slice(0, 5),
  }), {
    headers: { 'Content-Type': 'application/json', ...corsHeaders },
  })
})
