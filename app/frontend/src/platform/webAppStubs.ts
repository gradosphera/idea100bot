// @ts-nocheck
/**
 * Lazy-инициализация Telegram и MAX WebApp SDK stub'ов.
 *
 * Telegram SDK вшивается в iframe — этот код НЕ перезаписывает его.
 * Если SDK нет (браузер) — создаёт пустой объект, чтобы app не падал.
 *
 * Должен вызываться ДО detectPlatform() в main.tsx.
 */

// ---------- Telegram WebApp stub ----------
;(function initTelegramStub() {
  if (window.Telegram?.WebApp?.initData && window.Telegram.WebApp.initData.length > 0) {
    return
  }

  if (!window.Telegram) window.Telegram = {}
  if (!window.Telegram.WebApp) window.Telegram.WebApp = {}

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

  if (!WebApp.initData) WebApp.initData = ''
  if (!WebApp.initDataUnsafe) WebApp.initDataUnsafe = {}
})()

// ---------- MAX WebApp stub ----------
;(function initMaxStub() {
  if (window.WebApp?.initData && window.WebApp.initData.length > 0) {
    return
  }

  if (!window.WebApp) window.WebApp = {}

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

  if (!window.WebApp.initData) window.WebApp.initData = ''
  if (!window.WebApp.initDataUnsafe) window.WebApp.initDataUnsafe = {}
})()
