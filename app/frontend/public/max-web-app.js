/**
 * MAX WebApp SDK — локальная заглушка
 * Оригинал: https://max.ru/max-web-app.js
 * Предоставляет минимальный API для window.WebApp (MAX мессенджер)
 */
;(function () {
  'use strict'

  if (window.WebApp) return

  var WebApp = window.WebApp = {}

  var BackButton = {
    _handlers: [],
    show: function () { },
    hide: function () { },
    onClick: function (cb) { this._handlers.push(cb) },
    offClick: function (cb) { this._handlers = this._handlers.filter(function (h) { return h !== cb }) },
    visible: false,
  }
  WebApp.BackButton = BackButton

  var HapticFeedback = {
    impactOccurred: function (style) { },
    notificationOccurred: function (type) { },
    selectionChanged: function () { },
  }
  WebApp.HapticFeedback = HapticFeedback

  var events = {}
  WebApp.onEvent = function (name, handler) {
    events[name] = events[name] || []
    events[name].push(handler)
  }
  WebApp.offEvent = function (name, handler) {
    if (events[name]) events[name] = events[name].filter(function (h) { return h !== handler })
  }

  WebApp.isVersionAtLeast = function (v) { return true }
  WebApp.expand = function () { }
  WebApp.ready = function () { }
  WebApp.setHeaderColor = function () { }
  WebApp.enableClosingConfirmation = function () { }
  WebApp.disableClosingConfirmation = function () { }
  WebApp.openLink = function () { return Promise.resolve(false) }
  WebApp.openMaxLink = function () { return Promise.resolve(false) }
  WebApp.shareMaxContent = function () { return Promise.resolve() }
  WebApp.switchInlineQuery = function () { }
  WebApp.sendData = function () { }
  WebApp.close = function () { }
  WebApp.showPopup = function () { }

  if (!WebApp.initData) WebApp.initData = ''
  if (!WebApp.initDataUnsafe) WebApp.initDataUnsafe = {}

  function onThemeChange() {
    if (events.themeChanged) events.themeChanged.forEach(function (h) { h() })
  }
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', onThemeChange)
  }
})()
