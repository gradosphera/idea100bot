import { describe, it, assert, before, after } from 'node:test'
import * as assertModule from 'node:assert'

// Mock window before importing platformBridge
const originalWindow = globalThis.window

describe('platformBridge', () => {
  let mockWindow: typeof window

  before(() => {
    mockWindow = {
      Telegram: undefined,
      WebApp: undefined,
    } as typeof window
    ;(globalThis as any).window = mockWindow
  })

  after(() => {
    ;(globalThis as any).window = originalWindow
  })

  describe('detectPlatform', () => {
    it('should return "web" when no platform is detected', () => {
      mockWindow.Telegram = undefined
      mockWindow.WebApp = undefined
      // Re-import to get fresh module
      const { detectPlatform } = require('../src/platform/platformBridge.ts')
      assert.strictEqual(detectPlatform(), 'web')
    })

    it('should return "telegram" when Telegram WebApp has initData', () => {
      mockWindow.Telegram = { WebApp: { initData: 'test-data' } }
      mockWindow.WebApp = undefined
      const { detectPlatform } = require('../src/platform/platformBridge.ts')
      assert.strictEqual(detectPlatform(), 'telegram')
    })

    it('should return "max" when MAX WebApp has initData', () => {
      mockWindow.Telegram = undefined
      mockWindow.WebApp = { initData: 'test-data' }
      const { detectPlatform } = require('../src/platform/platformBridge.ts')
      assert.strictEqual(detectPlatform(), 'max')
    })

    it('should prefer Telegram over MAX', () => {
      mockWindow.Telegram = { WebApp: { initData: 'tg-data' } }
      mockWindow.WebApp = { initData: 'max-data' }
      const { detectPlatform } = require('../src/platform/platformBridge.ts')
      assert.strictEqual(detectPlatform(), 'telegram')
    })
  })

  describe('getInitDataRaw', () => {
    it('should return Telegram initData', () => {
      mockWindow.Telegram = { WebApp: { initData: 'telegram-init-data' } }
      mockWindow.WebApp = undefined
      const { getInitDataRaw } = require('../src/platform/platformBridge.ts')
      assert.strictEqual(getInitDataRaw(), 'telegram-init-data')
    })

    it('should return MAX initData when Telegram is absent', () => {
      mockWindow.Telegram = undefined
      mockWindow.WebApp = { initData: 'max-init-data' }
      const { getInitDataRaw } = require('../src/platform/platformBridge.ts')
      assert.strictEqual(getInitDataRaw(), 'max-init-data')
    })

    it('should return empty string when no initData', () => {
      mockWindow.Telegram = { WebApp: {} }
      mockWindow.WebApp = {}
      const { getInitDataRaw } = require('../src/platform/platformBridge.ts')
      assert.strictEqual(getInitDataRaw(), '')
    })
  })

  describe('getUser', () => {
    it('should return Telegram user', () => {
      mockWindow.Telegram = {
        WebApp: {
          initData: 'test',
          initDataUnsafe: {
            user: { id: 123, first_name: 'Иван', last_name: 'Иванов', username: 'ivan' },
          },
        },
      }
      mockWindow.WebApp = undefined
      const { getUser } = require('../src/platform/platformBridge.ts')
      const user = getUser()
      assert.ok(user)
      assert.strictEqual(user!.id, 123)
      assert.strictEqual(user!.first_name, 'Иван')
    })

    it('should return MAX user when Telegram is absent', () => {
      mockWindow.Telegram = undefined
      mockWindow.WebApp = {
        initData: 'test',
        initDataUnsafe: {
          user: { id: 456, first_name: 'Пётр' },
        },
      }
      const { getUser } = require('../src/platform/platformBridge.ts')
      const user = getUser()
      assert.ok(user)
      assert.strictEqual(user!.id, 456)
    })

    it('should return null when no user data', () => {
      mockWindow.Telegram = { WebApp: {} }
      mockWindow.WebApp = {}
      const { getUser } = require('../src/platform/platformBridge.ts')
      assert.strictEqual(getUser(), null)
    })
  })

  describe('getStartParam', () => {
    it('should return Telegram start_param', () => {
      mockWindow.Telegram = {
        WebApp: {
          initData: 'test',
          initDataUnsafe: { start_param: 'post:42' },
        },
      }
      mockWindow.WebApp = undefined
      const { getStartParam } = require('../src/platform/platformBridge.ts')
      assert.strictEqual(getStartParam(), 'post:42')
    })

    it('should return undefined when no start_param', () => {
      mockWindow.Telegram = { WebApp: { initData: 'test' } }
      mockWindow.WebApp = undefined
      const { getStartParam } = require('../src/platform/platformBridge.ts')
      assert.strictEqual(getStartParam(), undefined)
    })
  })
})
