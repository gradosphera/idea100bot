/**
 * Кросс-платформенный адаптер для Telegram и MAX.
 * Единый интерфейс для работы с нативным API обоих мессенджеров.
 */

// ---------- Типы ----------

export type Platform = 'telegram' | 'max' | 'web'

export interface HapticStyle {
  light?: void
  medium?: void
  heavy?: void
  success?: void
  error?: void
  warning?: void
  notificationOccurred?(type: 'success' | 'error' | 'warning'): void
  selectionChanged?(): void
  impactOccurred?(style: 'light' | 'medium' | 'heavy'): void
}

export interface WebAppBackButton {
  show?(): void
  hide?(): void
  onClick(handler: () => void): void
  offClick(handler: () => void): void
  visible?: boolean
}

export interface WebAppExtension {
  BackButton?: WebAppBackButton
  HapticFeedback?: HapticStyle
  isVersionAtLeast?(version: string): boolean
  expand?(): void
  ready?(): void
  setHeaderColor?(color: string): void
  enableClosingConfirmation?(): void
  disableClosingConfirmation?(): void
  onEvent?(event: 'themeChanged' | 'mainButtonClicked', handler?: () => void): void
  offEvent?(event: 'themeChanged' | 'mainButtonClicked', handler?: () => void): void
  colorScheme?: 'light' | 'dark'
}

export interface TelegramWebApp extends WebAppExtension {
  initData?: string
  initDataUnsafe?: {
    user?: {
      id: number
      first_name: string
      last_name?: string
      username?: string
      photo_url?: string
      language_code?: string
    }
    start_param?: string
  }
  openTelegramLink?(url: string): void
  openLink?(url: string, newWindow?: boolean): void
  switchInlineQuery?(query: string, chat_types?: string[]): void
  sendData?(data: string): void
  close?(): void
  openLink?(url: string, newWindow?: boolean): Promise<boolean>
  openTelegramLink?(url: string): Promise<void>
  showPopup?(
    params: { title?: string; message?: string; buttons: Array<{ id?: string; type: 'default' | 'ok' | 'close' | 'destructive' }> },
    callback?: (buttonId: string) => void,
  ): void
  onEvent?(event: string, handler?: () => void): void
  offEvent?(event: string, handler?: () => void): void
  themeParams?: {
    bg_color?: string
    text_color?: string
    hint_color?: string
    link_color?: string
    button_color?: string
    secondary_bg_color?: string
  }
}

export interface MaxWebApp extends WebAppExtension {
  initData?: string
  initDataUnsafe?: {
    user?: {
      id: number
      first_name: string
      last_name?: string
      username?: string
      photo_url?: string
    }
    start_param?: string
  }
  platform?: string
  version?: string
  deviceName?: string
  openLink?(url: string, newWindow?: boolean): Promise<boolean>
  openMaxLink?(url: string): Promise<boolean>
  shareMaxContent?(params: { text: string; link: string }): Promise<void>
  close?(): void
  onEvent?(event: string, handler?: () => void): void
  offEvent?(event: string, handler?: () => void): void
}

// ---------- Глобальные типы ----------

declare global {
  interface Window {
    Telegram?: { WebApp: TelegramWebApp }
    WebApp?: MaxWebApp
  }
}

// ---------- Утилиты ----------

/**
 * Определяет платформу на основе наличия Telegram/MAX SDK.
 * Проверяет initData (реальные данные от SDK) и наличие объекта WebApp (stub).
 */
export function detectPlatform(): Platform {
  if (typeof window === 'undefined') return 'web'

  // MAX SDK инжектируется синхронно MAX-клиентом с platform/version/deviceName
  // Это самый надёжный признак что мы в MAX
  if (window.WebApp && (
    (window as any).WebApp.platform ||
    (window as any).WebApp.deviceName ||
    (window as any).WebApp.version
  )) {
    console.log('[platform] detected MAX via platform/version/deviceName')
    return 'max'
  }

  // Реальные данные от MAX SDK (initData — URL-encoded строка)
  if ((window as any).WebApp?.initData && (window as any).WebApp.initData.length > 0) {
    console.log('[platform] detected MAX via initData')
    return 'max'
  }

  // Реальные данные от Telegram SDK
  if (window.Telegram?.WebApp?.initData && window.Telegram.WebApp.initData.length > 0) {
    console.log('[platform] detected Telegram via initData')
    return 'telegram'
  }

  // initDataUnsafe с реальным пользователем (MAX или Telegram)
  const maxUser = (window as any).WebApp?.initDataUnsafe?.user
  const tgUser = window.Telegram?.WebApp?.initDataUnsafe?.user
  if (maxUser && (maxUser as { id?: number }).id) {
    console.log('[platform] detected MAX via initDataUnsafe.user')
    return 'max'
  }
  if (tgUser && (tgUser as { id?: number }).id) {
    console.log('[platform] detected Telegram via initDataUnsafe.user')
    return 'telegram'
  }

  // Telegram SDK загружен (stub или реальный)
  if (window.Telegram?.WebApp) {
    console.log('[platform] detected Telegram via Telegram.WebApp stub')
    return 'telegram'
  }

  // MAX SDK загружен (stub)
  if ((window as any).WebApp) {
    console.log('[platform] detected MAX via WebApp stub')
    return 'max'
  }

  console.log('[platform] detected web (no SDK)')
  return 'web'
}

/**
 * Возвращает raw initData для серверной валидации.
 *
 * Telegram передаёт initData двумя способами:
 * 1. В URL hash: #tgWebAppData=...
 * 2. В URL search: ?tgWebAppData=...
 *
 * React Router использует HashRouter (#!/), поэтому hash переписывается.
 * Читаем initData из search params как fallback.
 */
export function getInitDataRaw(): string {
  // MAX SDK — initData (URL-encoded строка с данными сессии)
  if (window.WebApp?.initData && window.WebApp.initData.length > 0) {
    return window.WebApp.initData
  }

  // Telegram SDK — initData
  if (window.Telegram?.WebApp?.initData && window.Telegram.WebApp.initData.length > 0) {
    return window.Telegram.WebApp.initData
  }

  // React Router переписывает location.hash (#!/), поэтому initData
  // может быть в URL search params (?tgWebAppData=...)
  if (typeof window !== 'undefined') {
    const url = new URL(window.location.href)
    const searchData = url.searchParams.get('tgWebAppData')
    if (searchData && searchData.length > 0) {
      return searchData
    }
    // Также проверяем hash params (если URL без React Router hash)
    const hash = window.location.hash.replace(/^#/, '')
    if (hash) {
      const hashParams = new URLSearchParams(hash.split('?')[1] || hash)
      const hashData = hashParams.get('tgWebAppData')
      if (hashData && hashData.length > 0) {
        return hashData
      }
    }
  }

  return ''
}

/**
 * Извлекает данные пользователя из initData.
 */
export function getUser(): {
  id: number
  first_name: string
  last_name?: string
  username?: string
  photo_url?: string
} | null {
  const tgUser = window.Telegram?.WebApp?.initDataUnsafe?.user
  if (tgUser) return tgUser
  const maxUser = window.WebApp?.initDataUnsafe?.user
  if (maxUser) return maxUser
  return null
}

/**
 * Возвращает start_param из initData (для диплинков).
 * Парсит формат: init_<id>, idea_<id>, или просто <id>
 */
export function getStartParam(): string | undefined {
  const tgParam = window.Telegram?.WebApp?.initDataUnsafe?.start_param
  if (tgParam) return tgParam
  const maxParam = window.WebApp?.initDataUnsafe?.start_param
  if (maxParam) return maxParam
  return undefined
}

/**
 * Парсит start_param в ID инициативы.
 * Поддерживаемые форматы:
 *   - init_<id>
 *   - idea_<id>
 *   - просто <id> (число)
 */
export function parseDeepLink(startParam: string | undefined): number | null {
  if (!startParam) return null

  // Формат: init_<id> или idea_<id>
  const match = startParam.match(/^(?:init|idea)_(\d+)$/i)
  if (match) return parseInt(match[1], 10)

  // Просто числовой id
  const num = parseInt(startParam, 10)
  if (!isNaN(num) && num > 0) return num

  return null
}

// ---------- BackButton ----------

function getBackButton(): WebAppBackButton | undefined {
  const platform = getPlatform()
  if (platform === 'max' && window.WebApp?.BackButton) return window.WebApp.BackButton
  if (platform === 'telegram' && window.Telegram?.WebApp?.BackButton) return window.Telegram.WebApp.BackButton
  return undefined
}

export const backButton = {
  show(): void {
    getBackButton()?.show?.()
  },
  hide(): void {
    getBackButton()?.hide?.()
  },
  onClick(cb: () => void): void {
    getBackButton()?.onClick(cb)
  },
  offClick(cb: () => void): void {
    getBackButton()?.offClick(cb)
  },
}

// ---------- Haptic ----------

export const haptic = {
  impact(style: 'light' | 'medium' | 'heavy'): void {
    const platform = getPlatform()
    const hf = platform === 'max' ? window.WebApp?.HapticFeedback : platform === 'telegram' ? window.Telegram?.WebApp?.HapticFeedback : undefined
    if (!hf) return
    try {
      ;(hf as HapticStyle).impactOccurred?.(style)
    } catch {
      // Web/десктоп не поддерживает вибрацию
    }
  },
  notification(type: 'success' | 'error' | 'warning'): void {
    const platform = getPlatform()
    const hf = platform === 'max' ? window.WebApp?.HapticFeedback : platform === 'telegram' ? window.Telegram?.WebApp?.HapticFeedback : undefined
    if (!hf) return
    try {
      ;(hf as HapticStyle).notificationOccurred?.(type)
    } catch {
      // Web/десктоп не поддерживает вибрацию
    }
  },
  selection(): void {
    const platform = getPlatform()
    const hf = platform === 'max' ? window.WebApp?.HapticFeedback : platform === 'telegram' ? window.Telegram?.WebApp?.HapticFeedback : undefined
    if (!hf) return
    try {
      ;(hf as HapticStyle).selectionChanged?.()
    } catch {
      // Web/десктоп не поддерживает вибрацию
    }
  },
}

// ---------- Ссылки ----------

export function openExternalLink(url: string): void {
  const platform = getPlatform()
  if (platform === 'max') {
    if (url.startsWith('https://max.ru') || url.startsWith('https://t.me')) {
      window.WebApp?.openMaxLink?.(url)
    } else {
      window.WebApp?.openLink?.(url)
    }
  } else if (platform === 'telegram') {
    if (url.startsWith('https://t.me')) {
      window.Telegram?.WebApp?.openTelegramLink?.(url)
    } else {
      window.Telegram?.WebApp?.openLink?.(url)
    }
  }
}

export function sharePost(text: string, link: string): void {
  const platform = getPlatform()
  if (platform === 'max') {
    window.WebApp?.shareMaxContent?.({ text, link })
  } else if (platform === 'telegram') {
    const tgLink = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`
    window.Telegram?.WebApp?.openTelegramLink?.(tgLink)
  }
}

/**
 * Поделиться инициативой с поддержкой диплинков.
 * Формат диплинка: ?startapp=init_<id>
 */
export function shareInitiative(text: string, initiativeId: number): void {
  const link = `${window.location.origin}${window.location.pathname}#/post/${initiativeId}?startapp=init_${initiativeId}`
  sharePost(text, link)
}

// ---------- Closing confirmation ----------

export function closingConfirmation(enable: boolean): void {
  const platform = getPlatform()
  if (platform === 'max') {
    if (enable) window.WebApp?.enableClosingConfirmation?.()
    else window.WebApp?.disableClosingConfirmation?.()
  } else if (platform === 'telegram') {
    if (enable) window.Telegram?.WebApp?.enableClosingConfirmation?.()
    else window.Telegram?.WebApp?.disableClosingConfirmation?.()
  }
}

// ---------- Тема ----------

export function getThemeColor(): 'light' | 'dark' {
  const platform = getPlatform()
  if (platform === 'max' && window.WebApp?.colorScheme) return window.WebApp.colorScheme
  if (platform === 'telegram' && window.Telegram?.WebApp?.colorScheme) return window.Telegram.WebApp.colorScheme
  return 'light'
}

// ---------- Инициализация ----------

let _cachedPlatform: Platform | null = null
let _platformPromise: Promise<Platform> | null = null

function getPlatform(): Platform {
  if (_cachedPlatform) return _cachedPlatform

  // Пробуем синхронно
  const syncPlatform = detectPlatform()
  if (syncPlatform !== 'web') {
    _cachedPlatform = syncPlatform
    return syncPlatform
  }

  // Если web, но window.WebApp существует — ждём загрузки MAX SDK
  if (window.WebApp) {
    if (!_platformPromise) {
      _platformPromise = new Promise<Platform>((resolve) => {
        let attempts = 0
        const maxAttempts = 20 // 1 секунда максимум
        const check = () => {
          const p = detectPlatform()
          if (p !== 'web' || attempts >= maxAttempts) {
            _cachedPlatform = p
            resolve(p)
          } else {
            attempts++
            setTimeout(check, 50)
          }
        }
        setTimeout(check, 50)
      })
    }
    // Синхронно возвращаем 'web', но асинхронно платформа определится
    return 'web'
  }

  _cachedPlatform = 'web'
  return 'web'
}

/**
 * Асинхронно определяет платформу с ожиданием загрузки SDK.
 */
export async function getPlatformAsync(): Promise<Platform> {
  if (_cachedPlatform) return _cachedPlatform

  const syncPlatform = detectPlatform()
  if (syncPlatform !== 'web') {
    _cachedPlatform = syncPlatform
    return syncPlatform
  }

  if (_platformPromise) {
    return _platformPromise
  }

  return getPlatform() // fallback
}

export function ready(): void {
  const platform = getPlatform()
  if (platform === 'max') {
    window.WebApp?.ready?.()
  } else if (platform === 'telegram') {
    window.Telegram?.WebApp?.ready?.()
  }
}

export function expand(): void {
  const platform = getPlatform()
  if (platform === 'max') {
    window.WebApp?.expand?.()
  } else if (platform === 'telegram') {
    window.Telegram?.WebApp?.expand?.()
  }
}
