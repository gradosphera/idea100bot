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
  } else {
    // Авторизуемся через Supabase Edge Function
    const p = platform === 'web' ? 'telegram' : platform
    postInit(initData, p)
      .then((authResult) => {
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
      })
      .catch((error) => {
        console.error('Failed to initialize:', error)
        const errorMsg = error instanceof Error ? error.message : String(error)
        root.render(
          <MaxUI>
            <main style={{ padding: '20px', textAlign: 'center' }}>
              <h2>⚠️ Ошибка загрузки</h2>
              <p>Не удалось авторизоваться.</p>
              <details style={{ textAlign: 'left', fontSize: '12px', marginTop: '10px' }}>
                <summary>Детали</summary>
                <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{errorMsg}</pre>
              </details>
              <button type="button" onClick={() => window.location.reload()} style={{ marginTop: '15px' }}>
                Перезагрузить
              </button>
            </main>
          </MaxUI>,
        )
      })
  }
}

init()
