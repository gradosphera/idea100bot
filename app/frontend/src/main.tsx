// Инициализация WebApp SDK stub'ов (fallback для десктопа)
import './platform/webAppStubs'

import { MaxUI } from '@maxhub/max-ui'
import type { AuthResponse } from './supabase/types'
import { TonConnectUIProvider } from './ton/TonProvider'
import { createRoot } from 'react-dom/client'
import './styles.css'
import './features/entry/EntryScreen.css'
import './components/LoadingScreen.css'
import { getPlatformAsync, getInitDataRaw, ready, expand } from './platform/platformBridge'
import { maxRedirectAuth } from './supabase/auth'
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
          <TonConnectUIProvider>
            <App session={authResult} />
          </TonConnectUIProvider>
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
      <TonConnectUIProvider>
        <LoadingScreen timeout={30000} />
      </TonConnectUIProvider>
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
          <TonConnectUIProvider>
            <App session={mockUser} />
          </TonConnectUIProvider>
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
          <TonConnectUIProvider>
            <EntryScreen />
          </TonConnectUIProvider>
        </MaxUI>,
      )
    })
    return
  }

  // Проверяем есть ли auth_result от redirect auth
  const urlParams = new URLSearchParams(window.location.search)
  const authResultParam = urlParams.get('auth_result')

  if (authResultParam) {
    addLog('info', '[auth] auth_result found in URL params')
    try {
      const authResult: AuthResponse = JSON.parse(authResultParam)
      addLog('step', `[auth] success: user_id=${authResult.user_id}`)
      // Убираем auth_result из URL
      const newUrl = window.location.href.split('?')[0]
      window.history.replaceState({}, '', newUrl)
      void import('./app/App').then(({ App }) => {
        addLog('step', '[render] switching to App')
        root.render(
          <MaxUI>
            <TonConnectUIProvider>
              <App session={authResult} />
            </TonConnectUIProvider>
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
          <TonConnectUIProvider>
            <EntryScreen />
          </TonConnectUIProvider>
        </MaxUI>,
      )
    })
    return
  }

  addLog('info', '[auth] no auth_result — authenticating via Cloudflare Worker')

  // MAX WebView blocks all HTTP requests (fetch/XHR). Use redirect auth.
  // Telegram supports fetch — use direct POST with timeout.
  const endpoint = `${supabaseProxyUrl}/api/auth-miniapp`
  addLog('info', `[auth] platform: ${platform}, endpoint: ${endpoint}`)

  if (platform === 'max') {
    addLog('info', '[auth] MAX platform — using redirect auth')
    try {
      const result = await maxRedirectAuth(initData, platform)
      authResolved = true
      addLog('step', `[auth] redirect success: user_id=${result.user_id}`)

      void import('./app/App').then(({ App }) => {
        addLog('step', '[render] switching to App')
        root.render(
          <MaxUI>
            <TonConnectUIProvider>
              <App session={result} />
            </TonConnectUIProvider>
          </MaxUI>,
        )
      })
      return
    } catch (err: any) {
      addLog('error', `[auth] redirect auth failed: ${err?.message || String(err)}`)
      addLog('error', '[render] switching to EntryScreen (auth failed)')
      void import('./features/entry/EntryScreen').then(({ EntryScreen }) => {
        root.render(
          <MaxUI>
            <TonConnectUIProvider>
              <EntryScreen />
            </TonConnectUIProvider>
          </MaxUI>,
        )
      })
      return
    }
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
          <TonConnectUIProvider>
            <App session={authResult} />
          </TonConnectUIProvider>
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
  const currentUrl = window.location.href.split('#')[0]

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
            <TonConnectUIProvider>
              <App session={authResult} />
            </TonConnectUIProvider>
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
        <TonConnectUIProvider>
          <EntryScreen />
        </TonConnectUIProvider>
      </MaxUI>,
    )
  })
}, 120000)

init().then(() => clearTimeout(initTimeout)).catch(() => clearTimeout(initTimeout))
