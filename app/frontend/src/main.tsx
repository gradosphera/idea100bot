// Инициализация WebApp SDK stub'ов (ДО всех остальных импортов)
import './platform/webAppStubs'

import { MaxUI } from '@maxhub/max-ui'
import { postInit } from './supabase/auth'
import { TonConnectUIProvider } from './ton/TonProvider'
import { createRoot } from 'react-dom/client'
import './styles.css'
import './features/entry/EntryScreen.css'
import { detectPlatform, getInitDataRaw, ready, expand } from './platform/platformBridge'

// Инициализируем MAX UI провайдер
const root = createRoot(document.getElementById('root')!)

// Telegram SDK в iframe может подставить initData асинхронно.
// webAppStubs.ts поллит initData в течение 2 секунд.
// Ждём 2.5 секунды чтобы подхватить реальные данные от Telegram.
setTimeout(function initApp() {
  const platform = detectPlatform()
  const initData = getInitDataRaw()

  console.log('[init] platform:', platform, 'initData.length:', initData?.length)

  // Инициализация WebApp
  ready()
  expand()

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
        root.render(
          <MaxUI>
            <main style={{ padding: '20px', textAlign: 'center' }}>
              <h2>⚠️ Ошибка загрузки</h2>
              <p>Не удалось авторизоваться. Пожалуйста, перезапустите приложение.</p>
              <button type="button" onClick={() => window.location.reload()}>
                Перезагрузить
              </button>
            </main>
          </MaxUI>,
        )
      })
  }
}, 2500)
