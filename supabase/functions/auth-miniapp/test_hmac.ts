/**
 * Тест HMAC верификации.
 * Симулирует initData от Telegram и отправляет на Edge Function.
 * 
 * Запуск: deno run --allow-net test_hmac.ts
 */

// Генерируем тестовый initData (формат от Telegram)
function generateTestInitData(): string {
  const auth_date = Math.floor(Date.now() / 1000)
  const query_id = "AAH84k6iAAAAAYCQqFmLQfB"
  const user = JSON.stringify({
    id: 123456789,
    first_name: "Test",
    username: "testuser",
  })
  const chat_instance = "6741801199963493752"
  const chat_type = "sender"
  
  // Формируем строку параметров (без hash)
  const params = [
    `auth_date=${auth_date}`,
    `query_id=${query_id}`,
    `user=${encodeURIComponent(user)}`,
    `chat_instance=${chat_instance}`,
    `chat_type=${chat_type}`,
  ]
  
  // Сортируем по ключам
  params.sort((a, b) => {
    const keyA = a.split('=')[0]
    const keyB = b.split('=')[0]
    return keyA.localeCompare(keyB)
  })
  
  // Вычисляем HMAC-SHA256
  const dataCheckStr = params.join('\n')
  console.log('dataCheckStr:\n', dataCheckStr)
  console.log('\ndataCheckStr (raw bytes first 50):', 
    [...new TextEncoder().encode(dataCheckStr.substring(0, 50))].map(b => b.toString(16).padStart(2, '0')).join(' '))
  
  // Ключ = SHA256("WebAppData") + SHA256(bot_token)
  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN') || ''
  console.log('\nBot token (first 10):', botToken.substring(0, 10))
  
  const webAppDataBytes = new TextEncoder().encode('WebAppData')
  const botTokenHash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(botToken),
  )
  
  const keyData = new Uint8Array(webAppDataBytes.length + botTokenHash.byteLength)
  keyData.set(webAppDataBytes, 0)
  keyData.set(new Uint8Array(botTokenHash), webAppDataBytes.length)
  
  const hmacKey = await crypto.subtle.importKey(
    'raw', keyData, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  )
  
  const hashBuf = await crypto.subtle.sign('HMAC', hmacKey, new TextEncoder().encode(dataCheckStr))
  const hash = [...new Uint8Array(hashBuf)]
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
  
  const fullInitData = params.join('&') + `&hash=${hash}`
  
  console.log('\n=== Test initData ===')
  console.log('Full initData (first 200):', fullInitData.substring(0, 200))
  console.log('Computed hash:', hash)
  
  return fullInitData
}

async function main() {
  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN')
  if (!botToken) {
    console.error('TELEGRAM_BOT_TOKEN not set')
    Deno.exit(1)
  }
  
  const edgeFunctionUrl = Deno.env.get('EDGE_FUNCTION_URL') || 'http://localhost:54321/functions/v1/auth-miniapp'
  
  const initData = await generateTestInitData()
  
  console.log('\n=== Sending to Edge Function ===')
  
  const response = await fetch(edgeFunctionUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ initData, platform: 'telegram' }),
  })
  
  const text = await response.text()
  console.log('Status:', response.status)
  console.log('Response:', text.substring(0, 1000))
}

await main()
