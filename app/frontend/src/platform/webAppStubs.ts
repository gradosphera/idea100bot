// @ts-nocheck
/**
 * Lazy-инициализация Telegram и MAX WebApp SDK stub'ов.
 *
 * Telegram SDK вшивается в iframe — может появиться асинхронно.
 * Этот код НЕ создаёт initData — только методы.
 * Если Telegram SDK уже загружен — ничего не трогаем.
 */

// ---------- Telegram WebApp stub ----------
;(function initTelegramStub() {
  // Если Telegram SDK уже загружен с данными — ничего не трогаем
  if (window.Telegram?.WebApp?.initData && window.Telegram.WebApp.initData.length > 0) {
    return
  }

  // Создаём только если Telegram SDK ещё не вшит
  if (!window.Telegram) window.Telegram = {}
  if (!window.Telegram.WebApp) window.Telegram.WebApp = {}

  var WebApp = window.Telegram.WebApp

  // initData/initDataUnsafe — НЕ устанавливаем, Telegram подставит свои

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

  // ---------- Поллинг initData ----------
  // Telegram SDK может подставить initData асинхронно.
  // Поллим до 2 секунд чтобы подхватить реальные данные.
  if (!WebApp.initData) {
    var pollCount = 0
    var pollInterval = setInterval(function () {
      pollCount++
      var td = window.Telegram?.WebApp?.initData
      if (td && td.length > 0) {
        window.Telegram.WebApp.initData = td
        window.Telegram.WebApp.initDataUnsafe = window.Telegram.WebApp.initDataUnsafe || {}
        clearInterval(pollInterval)
        return
      }
      if (pollCount >= 40) { // 2 seconds at 50ms
        clearInterval(pollInterval)
      }
    }, 50)
  }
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
})()
