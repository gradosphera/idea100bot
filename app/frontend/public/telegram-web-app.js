/**
 * Telegram WebApp SDK — локальная заглушка
 * Оригинал: https://telegram.org/js/telegram-web-app.js
 * Предоставляет минимальный API для window.Telegram.WebApp
 */
;(function () {
  'use strict'

  if (window.Telegram && window.Telegram.WebApp) return

  var WebApp = window.Telegram = window.Telegram || {}
  WebApp.WebApp = {}

  var BackButton = {
    _handlers: [],
    show: function () { },
    hide: function () { },
    onClick: function (cb) { this._handlers.push(cb) },
    offClick: function (cb) { this._handlers = this._handlers.filter(function (h) { return h !== cb }) },
    visible: false,
  }
  WebApp.WebApp.BackButton = BackButton

  var HapticFeedback = {
    impactOccurred: function (style) { },
    notificationOccurred: function (type) { },
    selectionChanged: function () { },
  }
  WebApp.WebApp.HapticFeedback = HapticFeedback

  var events = {}
  WebApp.WebApp.onEvent = function (name, handler) {
    events[name] = events[name] || []
    events[name].push(handler)
  }
  WebApp.WebApp.offEvent = function (name, handler) {
    if (events[name]) events[name] = events[name].filter(function (h) { return h !== handler })
  }

  WebApp.WebApp.isVersionAtLeast = function (v) { return true }
  WebApp.WebApp.expand = function () { }
  WebApp.WebApp.ready = function () { }
  WebApp.WebApp.setHeaderColor = function () { }
  WebApp.WebApp.enableClosingConfirmation = function () { }
  WebApp.WebApp.disableClosingConfirmation = function () { }
  WebApp.WebApp.openLink = function () { return Promise.resolve(false) }
  WebApp.WebApp.openTelegramLink = function () { }
  WebApp.WebApp.openMaxLink = function () { return Promise.resolve(false) }
  WebApp.WebApp.switchInlineQuery = function () { }
  WebApp.WebApp.sendData = function () { }
  WebApp.WebApp.close = function () { }
  WebApp.WebApp.showPopup = function () { }
  WebApp.WebApp.shareMaxContent = function () { return Promise.resolve() }

  if (!window.Telegram.WebApp.initData) window.Telegram.WebApp.initData = ''
  if (!window.Telegram.WebApp.initDataUnsafe) window.Telegram.WebApp.initDataUnsafe = {}

  // Dispatch theme change
  function onThemeChange() {
    if (events.themeChanged) events.themeChanged.forEach(function (h) { h() })
  }
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', onThemeChange)
  }
})()
