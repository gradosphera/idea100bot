// @ts-nocheck
/**
 * Telegram WebApp SDK stub — fallback для десктопного браузера.
 *
 * В Telegram Mini App реальный SDK загружается из telegram-web-app.js.
 * Этот код только дополняет отсутствующие методы если SDK не загрузился.
 * Никогда не перезаписывает initData/initDataUnsafe.
 */

;(function initTelegramFallback() {
  // Если Telegram SDK уже загружен — ничего не трогаем
  if (window.Telegram?.WebApp) return

  // Если MAX SDK загружен с реальными данными — Telegram stub не нужен
  // MAX-клиент тоже предоставляет window.Telegram.WebApp для совместимости,
  // но реальные данные всегда в window.WebApp
  if (window.WebApp && (
    window.WebApp.initData ||
    window.WebApp.platform ||
    window.WebApp.deviceName ||
    window.WebApp.version
  )) {
    return
  }

  window.Telegram = window.Telegram || {}
  window.Telegram.WebApp = window.Telegram.WebApp || {}

  var WebApp = window.Telegram.WebApp

  if (!WebApp.BackButton) {
    WebApp.BackButton = {
      _handlers: [],
      show: function () { },
      hide: function () { },
      onClick: function (cb) { this._handlers.push(cb) },
      offClick: function (cb) { this._handlers = this._handlers.filter(function (h) { return h !== cb }) },
      visible: false,
    }
  }

  if (!WebApp.HapticFeedback) {
    WebApp.HapticFeedback = {
      impactOccurred: function () { },
      notificationOccurred: function () { },
      selectionChanged: function () { },
    }
  }

  if (!WebApp.onEvent) {
    var events = {}
    WebApp.onEvent = function (name, handler) {
      events[name] = events[name] || []
      events[name].push(handler)
    }
    WebApp.offEvent = function (name, handler) {
      if (events[name]) events[name] = events[name].filter(function (h) { return h !== handler })
    }
  }

  var methods = [
    'isVersionAtLeast', 'expand', 'ready', 'setHeaderColor',
    'enableClosingConfirmation', 'disableClosingConfirmation',
    'openLink', 'openTelegramLink', 'openMaxLink',
    'switchInlineQuery', 'sendData', 'close', 'showPopup',
    'shareMaxContent',
  ]
  methods.forEach(function (name) {
    if (typeof WebApp[name] === 'undefined') {
      WebApp[name] = function () { }
    }
  })
})()

// ---------- MAX WebApp stub ----------
;(function initMaxFallback() {
  // Если MAX SDK уже загружен с реальными данными — не создаём stub
  if (window.WebApp && (
    (window as any).WebApp.initData ||
    (window as any).WebApp.platform ||
    (window as any).WebApp.deviceName ||
    (window as any).WebApp.version
  )) {
    return
  }

  // Если MAX SDK уже загружен (даже без данных) — дополняем методы
  const existingWebApp = window.WebApp || {}
  const isNewWebApp = !window.WebApp

  if (isNewWebApp) {
    window.WebApp = {}
  }

  if (!(window as any).WebApp?.BackButton) {
    (window as any).WebApp.BackButton = {
      _handlers: [],
      show: function () { },
      hide: function () { },
      onClick: function (cb) { this._handlers.push(cb) },
      offClick: function (cb) { this._handlers = this._handlers.filter(function (h) { return h !== cb }) },
      visible: false,
    }
  }

  if (!(window as any).WebApp?.HapticFeedback) {
    (window as any).WebApp.HapticFeedback = {
      impactOccurred: function () { },
      notificationOccurred: function () { },
      selectionChanged: function () { },
    }
  }

  if (!(window as any).WebApp?.onEvent) {
    var events = {}
    ;(window as any).WebApp.onEvent = function (name: string, handler: () => void) {
      events[name] = events[name] || []
      events[name].push(handler)
    }
    ;(window as any).WebApp.offEvent = function (name: string, handler: () => void) {
      if (events[name]) events[name] = events[name].filter(function (h) { return h !== handler })
    }
  }

  var methods = [
    'isVersionAtLeast', 'expand', 'ready', 'setHeaderColor',
    'enableClosingConfirmation', 'disableClosingConfirmation',
    'openLink', 'openMaxLink', 'shareMaxContent',
    'switchInlineQuery', 'sendData', 'close', 'showPopup',
  ]
  methods.forEach(function (name) {
    if (typeof (window as any).WebApp[name] === 'undefined') {
      ;(window as any).WebApp[name] = function () { }
    }
  })
})()
