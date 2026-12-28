// Инициализация WebApp SDK stub'ов (fallback для десктопа)
import './platform/webAppStubs'

import { MaxUI } from '@maxhub/max-ui'
import type { AuthResponse } from './supabase/types'
import { postInit } from './supabase/auth'
import { TonConnectUIProvider } from './ton/TonProvider'
import { createRoot } from 'react-dom/client'
import './styles.css'
import './features/entry/EntryScreen.css'
import { getPlatformAsync, getInitDataRaw, ready, expand } from './platform/platformBridge'

// Инициализируем MAX UI провайдер
const root = createRoot(document.getElementById('root')!)

// MAX SDK загружается синхронно из CDN (max-web-app.js)
async function init() {
  const platform = await getPlatformAsync()
  const initData = getInitDataRaw()

  // Platform and initData loaded successfully

  // Инициализация WebApp
  ready()
  expand()

  // Dev mode: skip auth and EntryScreen, render App with mock user
  const isDev = new URLSearchParams(window.location.search).get('dev') !== null
  if (isDev) {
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

  // Авторизуемся через Supabase Edge Function (внутренний таймаут 60 сек)
  const authResult = await postInit(initData, platform === 'web' ? 'telegram' : platform)

  void import('./app/App').then((appModule) => {
    const { App } = appModule
    root.render(
      <MaxUI>
        <TonConnectUIProvider>
          <App session={authResult} />
        </TonConnectUIProvider>
      </MaxUI>,
    )
  })
}

// Fallback на случай если SDK не загрузился — через 30 секунд показываем EntryScreen
const initTimeout = setTimeout(() => {
  console.warn('[init] global timeout — rendering EntryScreen fallback')
  void import('./features/entry/EntryScreen').then(({ EntryScreen }) => {
    root.render(
      <MaxUI>
        <TonConnectUIProvider>
          <EntryScreen />
        </TonConnectUIProvider>
      </MaxUI>,
    )
  })
}, 30000)

init().then(() => clearTimeout(initTimeout)).catch(() => clearTimeout(initTimeout))
