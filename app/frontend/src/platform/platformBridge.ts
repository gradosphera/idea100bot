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
  _mtongaBackButton?: WebAppBackButton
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
    section_bg_color?: string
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
  _mtongaBackButton?: WebAppBackButton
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
 * Приоритет у Telegram: если запущено в Telegram, используем его нативный SDK,
 * даже если MAX SDK тоже загружен (max-web-app.js есть в index.html).
 */
export function detectPlatform(): Platform {
  if (typeof window === 'undefined') return 'web'

  const webApp = (window as any).WebApp
  const tgWebApp = window.Telegram?.WebApp

  // Telegram SDK загружен (stub или реальный) — приоритет при запуске в Telegram
  // Проверяем initData из SDK, из URL search params, и наличие самого объекта WebApp
  if (tgWebApp) {
    return 'telegram'
  }

  // Fallback: проверяем URL search params для tgWebAppData (Telegram передаёт initData в ?tgWebAppData=...)
  // Это нужно, потому что HashRouter переписывает location.hash, но search params остаются нетронутыми
  if (typeof window !== 'undefined') {
    try {
      const urlParams = new URLSearchParams(window.location.search)
      if (urlParams.has('tgWebAppData') || urlParams.has('tgWebAppDataInline')) {
        return 'telegram'
      }
    } catch {
      // ignore
    }
  }

  // MAX SDK загружен из CDN и имеет реальные данные (initData, platform, version, deviceName)
  if (webApp && (
    webApp.initData ||
    webApp.platform ||
    webApp.deviceName ||
    webApp.version
  )) {
    return 'max'
  }

  // Реальные данные от MAX SDK (initData — URL-encoded строка)
  if (webApp?.initData && webApp.initData.length > 0) {
    return 'max'
  }

  // initDataUnsafe с реальным пользователем (MAX)
  const maxUser = webApp?.initDataUnsafe?.user
  if (maxUser && (maxUser as { id?: number }).id) {
    return 'max'
  }

  // MAX SDK загружен (stub)
  if (webApp) {
    return 'max'
  }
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

/**
 * Определяет, загружен ли реальный Telegram WebApp SDK
 * (а не stub из webAppStubs.ts).
 */
function hasTelegramInitData(): boolean {
  const tg = window.Telegram?.WebApp
  if (!tg) return false
  if (tg.initData && tg.initData.length > 0) return true
  if (tg.initDataUnsafe?.user?.id) return true
  return false
}

/**
 * Ждёт полной загрузки Telegram SDK (BackButton доступен).
 * Telegram SDK загружается асинхронно — initData появляется раньше BackButton.
 * Возвращает undefined если это не Telegram (MAX/web).
 */
function getTelegramBackButton(): WebAppBackButton | undefined {
  const tg = window.Telegram?.WebApp
  if (!tg || !hasTelegramInitData()) return undefined

  // Новый API (Mini Apps v6.1+): tg.BackButton
  if (tg.BackButton) return tg.BackButton as unknown as WebAppBackButton
  // Старый API: showBackButton/hideBackButton + onEvent('backButtonClicked')
  if (typeof (tg as any).showBackButton === 'function') {
    if (!tg._mtongaBackButton) {
      const handlers: Array<() => void> = []
      tg._mtongaBackButton = {
        show() { (tg as any).showBackButton?.() },
        hide() { (tg as any).hideBackButton?.() },
        onClick(cb: () => void) {
          handlers.push(cb)
          tg.onEvent?.('backButtonClicked', cb)
        },
        offClick(cb: () => void) {
          const idx = handlers.indexOf(cb)
          if (idx !== -1) handlers.splice(idx, 1)
          tg.offEvent?.('backButtonClicked', cb)
        },
        get visible() { return false },
      } as unknown as WebAppBackButton
    }
    return tg._mtongaBackButton
  }
  return undefined
}

type BackButtonHandler = () => void

interface BackButtonApi extends WebAppBackButton {
  onClick(cb: BackButtonHandler): (() => void) | void
}

// true когда платформа определена (Telegram ждёт SDK, MAX/web сразу готов)
let backButtonReady = false

function getBackButton(): BackButtonApi | undefined {
  // Telegram — ждём готовности SDK (polling 50ms, 5s timeout)
  if (!backButtonReady) {
    const tgBtn = getTelegramBackButton()
    if (tgBtn) {
      backButtonReady = true
      return tgBtn as unknown as BackButtonApi
    }
    // Если это MAX — webAppStubs создаст window.WebApp.BackButton синхронно
    const wb = window.WebApp
    if (wb && (wb as any).BackButton) {
      backButtonReady = true
      return (wb as any).BackButton as unknown as BackButtonApi
    }
    // Если это MAX со старым API
    if (wb && typeof (wb as any).showBackButton === 'function') {
      if (!(wb as any)._mtongaBackButton) {
        ;(wb as any)._mtongaBackButton = {
          show() { (wb as any).showBackButton?.() },
          hide() { (wb as any).hideBackButton?.() },
          onClick(cb: () => void) { (wb as any).onClick?.(cb) },
          offClick(cb: () => void) { (wb as any).offClick?.(cb) },
          get visible() { return false },
        } as unknown as BackButtonApi
      }
      backButtonReady = true
      return (wb as any)._mtongaBackButton as BackButtonApi
    }
    // Telegram SDK ещё не готов — вернём undefined, retry будет
    return undefined
  }

  // Telegram (если уже готов)
  const tgBtn = getTelegramBackButton()
  if (tgBtn) return tgBtn as unknown as BackButtonApi

  // MAX WebApp (fallback)
  const wb = window.WebApp
  if (wb) {
    if ((wb as any).BackButton) return (wb as any).BackButton as unknown as BackButtonApi
    if (typeof (wb as any).showBackButton === 'function') {
      if (!(wb as any)._mtongaBackButton) {
        ;(wb as any)._mtongaBackButton = {
          show() { (wb as any).showBackButton?.() },
          hide() { (wb as any).hideBackButton?.() },
          onClick(cb: () => void) { (wb as any).onClick?.(cb) },
          offClick(cb: () => void) { (wb as any).offClick?.(cb) },
          get visible() { return false },
        } as unknown as BackButtonApi
      }
      return (wb as any)._mtongaBackButton as BackButtonApi
    }
  }

  return undefined
}

export const backButton = {
  show(): void {
    getBackButton()?.show?.()
  },
  hide(): void {
    getBackButton()?.hide?.()
  },
  onClick(cb: BackButtonHandler): void {
    getBackButton()?.onClick?.(cb)
  },
  offClick(cb: BackButtonHandler): void {
    getBackButton()?.offClick?.(cb)
  },
  get visible(): boolean {
    const btn = getBackButton()
    return btn?.visible ?? false
  },
  get exists(): boolean {
    return getBackButton() !== undefined
  },
}

// ---------- Haptic ----------

export const haptic = {
  impact(style: 'light' | 'medium' | 'heavy'): void {
    const platform = getPlatform()
    if (platform === 'max') {
      // MAX Android WebView doesn't support HapticFeedback methods — skip silently
      return
    }
    const hf = platform === 'telegram' ? window.Telegram?.WebApp?.HapticFeedback : undefined
    if (!hf) return
    try {
      ;(hf as HapticStyle).impactOccurred?.(style)
    } catch {
      // Web/десктоп не поддерживает вибрацию
    }
  },
  notification(type: 'success' | 'error' | 'warning'): void {
    const platform = getPlatform()
    if (platform === 'max') {
      // MAX Android WebView doesn't support HapticFeedback — skip silently
      return
    }
    const hf = platform === 'telegram' ? window.Telegram?.WebApp?.HapticFeedback : undefined
    if (!hf) return
    try {
      ;(hf as HapticStyle).notificationOccurred?.(type)
    } catch {
      // Web/десктоп не поддерживает вибрацию
    }
  },
  selection(): void {
    const platform = getPlatform()
    if (platform === 'max') {
      // MAX Android WebView doesn't support HapticFeedback — skip silently
      return
    }
    const hf = platform === 'telegram' ? window.Telegram?.WebApp?.HapticFeedback : undefined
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

/**
 * Применяет тему из Telegram SDK к CSS переменным.
 * Читает themeParams и устанавливает data-theme атрибут.
 * Подписывается на themeChanged для динамического обновления.
 */
export function applyTelegramTheme(): void {
  const tg = window.Telegram?.WebApp
  if (!tg) return

  const apply = () => {
    const scheme = tg.colorScheme || 'light'
    document.documentElement.setAttribute('data-theme', scheme)

    // Применяем themeParams к CSS переменным
    const params = tg.themeParams
    if (!params) return

    const root = document.documentElement
    if (params.bg_color) root.style.setProperty('--tg-fallback-bg', params.bg_color)
    if (params.text_color) root.style.setProperty('--tg-fallback-text', params.text_color)
    if (params.hint_color) root.style.setProperty('--tg-fallback-hint', params.hint_color)
    if (params.link_color) root.style.setProperty('--tg-fallback-link', params.link_color)
    if (params.button_color) root.style.setProperty('--tg-fallback-accent', params.button_color)
    if (params.secondary_bg_color) root.style.setProperty('--tg-fallback-secondary-bg', params.secondary_bg_color)
    if (params.section_bg_color) root.style.setProperty('--tg-fallback-section-bg', params.section_bg_color)

    // MAX UI рендерит свой контейнер поверх body — ставим фон на body
    document.body.style.background = scheme === 'dark' ? '#171b20' : ''
  }

  // Применяем сразу
  apply()

  // Подписываемся на изменения темы
  tg.onEvent?.('themeChanged', apply)
}

/**
 * Применяет тему из MAX SDK к body (фон тёмной темы).
 * MAX UI рендерит свой контейнер поверх body, поэтому CSS не покрывает область под ним.
 */
export function applyMaxTheme(): void {
  const wb = window.WebApp
  if (!wb) return

  const apply = () => {
    const scheme = wb.colorScheme || 'light'
    document.body.style.background = scheme === 'dark' ? '#171b20' : ''
  }

  apply()

  // MAX SDK не имеет themeChanged, но можно подписаться на initDataChanged
  wb.onEvent?.('initDataChanged', apply)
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
    return _platformPromise
  }

  _cachedPlatform = 'web'
  return 'web'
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
