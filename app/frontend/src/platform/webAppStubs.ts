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
  if (window.WebApp) return

  window.WebApp = window.WebApp || {}

  if (!window.WebApp.BackButton) {
    window.WebApp.BackButton = {
      _handlers: [],
      show: function () { },
      hide: function () { },
      onClick: function (cb) { this._handlers.push(cb) },
      offClick: function (cb) { this._handlers = this._handlers.filter(function (h) { return h !== cb }) },
      visible: false,
    }
  }

  if (!window.WebApp.HapticFeedback) {
    window.WebApp.HapticFeedback = {
      impactOccurred: function () { },
      notificationOccurred: function () { },
      selectionChanged: function () { },
    }
  }

  if (!window.WebApp.onEvent) {
    var events = {}
    window.WebApp.onEvent = function (name, handler) {
      events[name] = events[name] || []
      events[name].push(handler)
    }
    window.WebApp.offEvent = function (name, handler) {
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
    if (typeof window.WebApp[name] === 'undefined') {
      window.WebApp[name] = function () { }
    }
  })
})()
