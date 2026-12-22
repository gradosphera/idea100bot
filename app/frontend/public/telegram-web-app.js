/**
 * Telegram WebApp SDK — локальная заглушка
 * Оригинал: https://telegram.org/js/telegram-web-app.js
 *
 * Аддитивный паттерн: добавляет отсутствующие методы к window.Telegram.WebApp.
 * Если Telegram уже вшил SDK (в iframe) — не трогает initData/initDataUnsafe,
 * только дополняет отсутствующие методы.
 * Если SDK нет (браузер) — создаёт пустой объект, чтобы app не падал.
 */
;(function () {
  'use strict'

  var events = {}

  // Создаём window.Telegram если нет
  if (!window.Telegram) window.Telegram = {}

  // Создаём WebApp если нет
  if (!window.Telegram.WebApp) window.Telegram.WebApp = {}

  var WebApp = window.Telegram.WebApp

  // BackButton
  if (!WebApp.BackButton) {
    var BackButton = {
      _handlers: [],
      show: function () { },
      hide: function () { },
      onClick: function (cb) { this._handlers.push(cb) },
      offClick: function (cb) { this._handlers = this._handlers.filter(function (h) { return h !== cb }) },
      visible: false,
    }
    WebApp.BackButton = BackButton
  }

  // HapticFeedback
  if (!WebApp.HapticFeedback) {
    WebApp.HapticFeedback = {
      impactOccurred: function (style) { },
      notificationOccurred: function (type) { },
      selectionChanged: function () { },
    }
  }

  // Events
  if (!WebApp.onEvent) {
    WebApp.onEvent = function (name, handler) {
      events[name] = events[name] || []
      events[name].push(handler)
    }
    WebApp.offEvent = function (name, handler) {
      if (events[name]) events[name] = events[name].filter(function (h) { return h !== handler })
    }
  }

  // Utility methods — only set if not already defined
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

  // initData / initDataUnsafe — только если пусты (Telegram уже заполнит реальные данные)
  if (!WebApp.initData) WebApp.initData = ''
  if (!WebApp.initDataUnsafe) WebApp.initDataUnsafe = {}

  // Theme change listener
  function onThemeChange() {
    if (events.themeChanged) events.themeChanged.forEach(function (h) { h() })
  }
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', onThemeChange)
  }
})()
