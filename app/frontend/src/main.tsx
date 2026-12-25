// Инициализация WebApp SDK stub'ов (fallback для десктопа)
import './platform/webAppStubs'

import { MaxUI } from '@maxhub/max-ui'
import { postInit } from './supabase/auth'
import { TonConnectUIProvider } from './ton/TonProvider'
import { createRoot } from 'react-dom/client'
import './styles.css'
import './features/entry/EntryScreen.css'
import { getPlatformAsync, getInitDataRaw, ready, expand } from './platform/platformBridge'

// Инициализируем MAX UI провайдер
const root = createRoot(document.getElementById('root')!)

// MAX SDK инжектируется асинхронно, поэтому ждём SDK
async function init() {
  console.log('[init] starting, window.WebApp:', typeof (window as any).WebApp, 'window.Telegram?.WebApp:', typeof (window as any).Telegram?.WebApp)
  
  // Ждём загрузки SDK (до 1 секунды)
  await new Promise<void>((resolve) => {
    let attempts = 0
    const maxAttempts = 20
    const check = () => {
      const webApp = (window as any).WebApp
      const tgWebApp = (window as any).Telegram?.WebApp
      console.log('[init] polling', attempts, 'WebApp:', webApp ? 'exists' : 'null', 'TG:', tgWebApp ? 'exists' : 'null')
      if (webApp) {
        console.log('[init] WebApp keys:', Object.keys(webApp).slice(0, 10).join(', '))
        console.log('[init] WebApp.platform:', (webApp as any).platform)
        console.log('[init] WebApp.version:', (webApp as any).version)
        console.log('[init] WebApp.deviceName:', (webApp as any).deviceName)
        console.log('[init] WebApp.initData:', (webApp as any).initData?.substring(0, 50))
        console.log('[init] WebApp.initDataUnsafe:', (webApp as any).initDataUnsafe)
      }
      const hasWebApp = webApp && (
        (webApp as any).initData?.length > 0 ||
        (webApp as any).initDataUnsafe?.user ||
        (webApp as any).platform ||
        (webApp as any).version ||
        (webApp as any).deviceName
      )
      const hasTgWebApp = tgWebApp && (
        (tgWebApp as any).initData?.length > 0 ||
        (tgWebApp as any).initDataUnsafe?.user
      )
      if (hasWebApp || hasTgWebApp || attempts >= maxAttempts) {
        console.log('[init] SDK loaded after', attempts, 'attempts')
        resolve()
      } else {
        attempts++
        setTimeout(check, 50)
      }
    }
    setTimeout(check, 50)
  })

  const platform = await getPlatformAsync()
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
