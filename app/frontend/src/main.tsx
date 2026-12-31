// Инициализация WebApp SDK stub'ов (fallback для десктопа)
import './platform/webAppStubs'

import { MaxUI } from '@maxhub/max-ui'
import type { AuthResponse } from './supabase/types'
import { createRoot } from 'react-dom/client'
import './styles.css'
import './features/entry/EntryScreen.css'
import './components/LoadingScreen.css'
import { getPlatformAsync, getInitDataRaw, ready, expand } from './platform/platformBridge'
import { LoadingScreen } from './components/LoadingScreen'
import { addLog } from './debugTerminal'

// Основной root
const root = createRoot(document.getElementById('root')!)

const supabaseProxyUrl = import.meta.env.VITE_SUPABASE_PROXY_URL || ''

let authResolved = false

// Слушаем postMessage от Worker
window.addEventListener('message', (event) => {
  if (authResolved) return

  const data = event.data
  if (data?.type === 'auth_result') {
    authResolved = true
    const authResult: AuthResponse = data.data
    addLog('step', `[auth] received via postMessage: user_id=${authResult.user_id}`)

    void import('./app/App').then(({ App }) => {
      addLog('step', '[render] switching to App')
      root.render(
        <MaxUI>
          
            <App session={authResult} />
          
        </MaxUI>,
      )
    })
  }
})

// MAX SDK загружается синхронно из CDN (max-web-app.js)
async function init() {
  addLog('step', 'init start')

  const platform = await getPlatformAsync()
  addLog('step', `[platform] detected: ${platform}`)

  const initData = getInitDataRaw()
  if (initData) {
    addLog('info', `[initData] length: ${initData.length}`)
  } else {
    addLog('warn', '[initData] empty')
  }

  // Инициализация WebApp
  ready()
  addLog('info', '[webapp] ready() called')

  expand()
  addLog('info', '[webapp] expand() called')

  // Показываем loading-экран сразу (не чёрный/белый экран)
  root.render(
    <MaxUI>
      
        <LoadingScreen timeout={30000} />
      
    </MaxUI>,
  )

  // Dev mode: skip auth and EntryScreen, render App with mock user
  const isDev = new URLSearchParams(window.location.search).get('dev') !== null
  if (isDev) {
    addLog('info', '[dev] dev-mode active — skipping auth')
    const mockUser: AuthResponse = {
      user_id: 'dev-user-00000000000000000000000000000000',
      external_id: '123456789',
      platform: 'max',
      username: 'devuser',
      first_name: 'Dev',
      last_name: 'User',
      photo_url: null,
      photo_base64: null,
      is_admin: false,
      start_param: undefined,
      mini_app_url: 'https://idea100bot.dao-f7d.workers.dev',
    }
    void import('./app/App').then(({ App }) => {
      addLog('step', '[render] switching to App')
      root.render(
        <MaxUI>
          
            <App session={mockUser} />
          
        </MaxUI>,
      )
    })
    return
  }

  // Если нет initData — показываем экран входа
  if (!initData) {
    addLog('error', '[render] switching to EntryScreen (no initData)')
    void import('./features/entry/EntryScreen').then(({ EntryScreen }) => {
      root.render(
        <MaxUI>
          
            <EntryScreen />
          
        </MaxUI>,
      )
    })
    return
  }

  // Проверяем есть ли auth_result от redirect auth
  // Check in order: window.name (Worker redirect), hash (direct redirect), localStorage (legacy), query string (legacy)
  let authResultParam: string | null = null

  // 1. window.name — set by Worker HTML redirect (persists across navigation)
  try {
    if (window.name && window.name.startsWith('auth_result:')) {
      authResultParam = JSON.parse(window.name.substring('auth_result:'.length))
      window.name = ''
    }
  } catch {}

  // 2. Hash fragment — direct redirect with auth_result in URL
  if (!authResultParam) {
    try {
      const hashParams = new URLSearchParams(window.location.hash.split('?')[1] || '')
      authResultParam = hashParams.get('auth_result')
    } catch {}
  }

  // 3. localStorage — set by Worker HTML redirect (may persist in some cases)
  if (!authResultParam) {
    try {
      const stored = localStorage.getItem('auth_result')
      if (stored) {
        authResultParam = stored
        localStorage.removeItem('auth_result')
      }
    } catch {}
  }

  // 4. Query string — legacy
  if (!authResultParam) {
    try {
      const urlParams = new URLSearchParams(window.location.search)
      authResultParam = urlParams.get('auth_result')
    } catch {}
  }

  if (authResultParam) {
    addLog('info', '[auth] auth_result found')
    try {
      let authResult: AuthResponse = JSON.parse(authResultParam)
      addLog('step', `[auth] success: user_id=${authResult.user_id}`)
      // Убираем auth_result из URL (both hash and query)
      const newUrl = window.location.href.split('#')[0].split('?')[0]
      window.history.replaceState({}, '', newUrl)

      // Photo_base64 not included in short auth result (URL length limit).
      // App will load photo on demand if needed.
      addLog('info', `[auth] rendering app without photo_base64 (user_id=${authResult.user_id})`)

      void import('./app/App').then(({ App }) => {
        addLog('step', '[render] switching to App')
        root.render(
          <MaxUI>
            
              <App session={authResult} />
            
          </MaxUI>,
        )
      })
      return
    } catch (err: any) {
      addLog('error', `[auth] failed to parse auth_result: ${err?.message || String(err)}`)
    }
  }

  // Нет auth_result — делаем redirect через openLink
  if (!supabaseProxyUrl) {
    addLog('error', '[auth] no proxy configured')
    addLog('error', '[render] switching to EntryScreen (no proxy)')
    void import('./features/entry/EntryScreen').then(({ EntryScreen }) => {
      root.render(
        <MaxUI>
          
            <EntryScreen />
          
        </MaxUI>,
      )
    })
    return
  }

  addLog('info', '[auth] no auth_result — authenticating via Cloudflare Worker')

  // MAX WebView blocks all HTTP requests (fetch/XHR). Use redirect auth.
  // Telegram supports fetch — use direct POST with timeout.
  const currentUrl = window.location.href.split('#')[0]
  const endpoint = `${supabaseProxyUrl}/api/auth-miniapp`
  addLog('info', `[auth] platform: ${platform}, endpoint: ${endpoint}`)

  if (platform === 'max') {
    addLog('info', '[auth] MAX platform — using iframe form submit')
    // Use iframe form submit (same as Telegram fallback) — more reliable than redirect
    const iframe = document.createElement('iframe')
    iframe.style.display = 'none'
    document.body.appendChild(iframe)

    const form = document.createElement('form')
    form.action = `${supabaseProxyUrl}/api/auth-miniapp`
    form.method = 'POST'
    form.style.display = 'none'

    const initDataField = document.createElement('input')
    initDataField.type = 'hidden'
    initDataField.name = 'initData'
    initDataField.value = initData
    form.appendChild(initDataField)

    const platformField = document.createElement('input')
    platformField.type = 'hidden'
    platformField.name = 'platform'
    platformField.value = platform

    const callbackField = document.createElement('input')
    callbackField.type = 'hidden'
    callbackField.name = 'callback'
    callbackField.value = currentUrl
    form.appendChild(callbackField)

    document.body.appendChild(form)
    addLog('info', '[auth] submitting iframe form for MAX...')
    form.submit()

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'auth_result') {
        authResolved = true
        addLog('info', '[auth] received postMessage from MAX iframe')
        const authResult: AuthResponse = event.data.data
        addLog('step', `[auth] success: user_id=${authResult.user_id}`)
        window.removeEventListener('message', handleMessage)

        void import('./app/App').then(({ App }) => {
          addLog('step', '[render] switching to App')
          root.render(
            <MaxUI>
              <App session={authResult} />
            </MaxUI>,
          )
        })
      }
    }

    window.addEventListener('message', handleMessage)
    return
  }

  // Telegram: use direct POST with timeout
  addLog('info', `[auth] POST to ${endpoint}`)
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 30000)

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ initData, platform }),
      signal: controller.signal,
    })

    clearTimeout(timeoutId)
    const text = await resp.text()
    addLog('info', `[auth] response status: ${resp.status}, body (first 200): ${text.substring(0, 200)}`)

    if (!resp.ok) {
      throw new Error(`Auth failed: ${resp.status} ${text.substring(0, 200)}`)
    }

    const authResult: AuthResponse = JSON.parse(text)
    authResolved = true
    addLog('step', `[auth] success: user_id=${authResult.user_id}`)

    void import('./app/App').then(({ App }) => {
      addLog('step', '[render] switching to App')
      root.render(
        <MaxUI>
          
            <App session={authResult} />
          
        </MaxUI>,
      )
    })
    return
  } catch (err: any) {
    clearTimeout(timeoutId)
    addLog('warn', `[auth] fetch failed: ${err?.message || String(err)}, falling back to iframe`)
    // Fallback: iframe form submit for browsers that block fetch
  }

  // Fallback: Create hidden iframe for auth communication
  const iframe = document.createElement('iframe')
  iframe.style.display = 'none'
  document.body.appendChild(iframe)

  const form = document.createElement('form')
  form.action = `${supabaseProxyUrl}/api/auth-miniapp`
  form.method = 'POST'
  form.target = ''
  form.style.display = 'none'

  const initDataField = document.createElement('input')
  initDataField.type = 'hidden'
  initDataField.name = 'initData'
  initDataField.value = initData
  form.appendChild(initDataField)

  const platformField = document.createElement('input')
  platformField.type = 'hidden'
  platformField.name = 'platform'
  platformField.value = platform
  form.appendChild(platformField)

  const callbackField = document.createElement('input')
  callbackField.type = 'hidden'
  callbackField.name = 'callback'
  callbackField.value = currentUrl
  form.appendChild(callbackField)

  document.body.appendChild(form)
  addLog('info', '[auth] submitting form to iframe...')
  form.submit()

  const handleMessage = (event: MessageEvent) => {
    if (event.data?.type === 'auth_result') {
      authResolved = true
      addLog('info', '[auth] received postMessage from iframe')
      const authResult: AuthResponse = event.data.data
      addLog('step', `[auth] success: user_id=${authResult.user_id}`)
      window.removeEventListener('message', handleMessage)

      void import('./app/App').then(({ App }) => {
        addLog('step', '[render] switching to App')
        root.render(
          <MaxUI>
            
              <App session={authResult} />
            
          </MaxUI>,
        )
      })
    }
  }

  window.addEventListener('message', handleMessage)
}

// Fallback на случай если SDK не загрузился — через 120 секунд показываем EntryScreen
const initTimeout = setTimeout(() => {
  addLog('error', '[timeout] global 120s fired')
  addLog('error', '[render] switching to EntryScreen (global timeout)')
  void import('./features/entry/EntryScreen').then(({ EntryScreen }) => {
    root.render(
      <MaxUI>
        
          <EntryScreen />
        
      </MaxUI>,
    )
  })
}, 120000)

init().then(() => clearTimeout(initTimeout)).catch(() => clearTimeout(initTimeout))
