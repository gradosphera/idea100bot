// Инициализация WebApp SDK stub'ов (fallback для десктопа)
import './platform/webAppStubs'

import { MaxUI } from '@maxhub/max-ui'
import type { AuthResponse } from './supabase/types'
import { postInit } from './supabase/auth'
import { TonConnectUIProvider } from './ton/TonProvider'
import { createRoot } from 'react-dom/client'
import './styles.css'
import './features/entry/EntryScreen.css'
import './components/LoadingScreen.css'
import { getPlatformAsync, getInitDataRaw, ready, expand } from './platform/platformBridge'
import { LoadingScreen } from './components/LoadingScreen'

// Инициализируем MAX UI провайдер
const root = createRoot(document.getElementById('root')!)

interface LogEntry {
  time: string
  level: 'info' | 'warn' | 'error' | 'step'
  message: string
}

const logEntries: LogEntry[] = []
const MAX_LOG = 15

function addLog(level: LogEntry['level'], message: string) {
  const entry: LogEntry = {
    time: new Date().toLocaleTimeString('ru-RU', { hour12: false }),
    level,
    message,
  }
  logEntries.push(entry)
  if (logEntries.length > MAX_LOG) {
    logEntries.shift()
  }
  console.log(`[init] [${level.toUpperCase()}] ${message}`)
}

// Инициализация MAX UI провайдер

// MAX SDK загружается синхронно из CDN (max-web-app.js)
async function init() {
  addLog('step', 'init start')

  addLog('info', '[platform] detect start')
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
        <LoadingScreen
          timeout={30000}
          onLog={(entry) => {
            logEntries.push(entry)
            if (logEntries.length > MAX_LOG) logEntries.shift()
          }}
        />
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

  // Авторизуемся через Supabase Edge Function (таймаут 30 сек)
  addLog('info', `[auth] starting (platform=${platform}, initDataLen=${initData.length})`)
  let authResult: AuthResponse
  try {
    authResult = await postInit(initData, platform === 'web' ? 'telegram' : platform)
  } catch (error: any) {
    addLog('error', `[auth] failed: ${error?.message || String(error)}`)
    void import('./features/entry/EntryScreen').then(({ EntryScreen }) => {
      addLog('error', '[render] switching to EntryScreen (auth failed)')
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

  addLog('step', `[auth] success: user_id=${authResult.user_id}`)

  // Auth success — заменяем LoadingScreen на App
  void import('./app/App').then((appModule) => {
    addLog('step', '[render] switching to App')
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
