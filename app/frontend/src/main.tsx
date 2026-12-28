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

  // Авторизуемся через Supabase Edge Function с таймаутом
  const authPromise = postInit(initData, platform === 'web' ? 'telegram' : platform)

  try {
    const authResult = await Promise.race([
      authPromise,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Таймаут авторизации (10 сек)')), 10000),
      ),
    ])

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
  } catch (error) {
    // При таймауте авторизации показываем EntryScreen
    console.warn('[init] auth timeout, falling back to EntryScreen:', error)
    void import('./features/entry/EntryScreen').then(({ EntryScreen }) => {
      root.render(
        <MaxUI>
          <TonConnectUIProvider>
            <EntryScreen />
          </TonConnectUIProvider>
        </MaxUI>,
      )
    })
  }
}

// Запускаем инициализацию с таймаутом — если SDK не загрузился за 5 секунд,
// показываем EntryScreen как fallback (черный экран вместо зависания)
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
}, 15000)

init().then(() => clearTimeout(initTimeout)).catch(() => clearTimeout(initTimeout))
