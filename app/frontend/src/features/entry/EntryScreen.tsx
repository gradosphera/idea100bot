import { useState } from 'react'
import { Button, Typography } from '@maxhub/max-ui'
import { detectPlatform } from '../../platform/platformBridge'
import { haptic } from '../../platform/platformBridge'

export function EntryScreen() {
  const [loading, setLoading] = useState<string | null>(null)
  const platform = detectPlatform()

  const handleOpenMax = () => {
    setLoading('max')
    haptic.impact('light')
    window.open('https://max.ru/id2703102708_4_bot', '_blank')
    setLoading(null)
  }

  const handleOpenTelegram = () => {
    setLoading('telegram')
    haptic.impact('light')
    window.open('https://t.me/idea100app/new', '_blank')
    setLoading(null)
  }

  return (
    <div className="entry-screen">
      <div className="entry-screen__content">
        <Typography.Title className="entry-screen__title">Идеи 100-летия</Typography.Title>
        <Typography.Text className="entry-screen__hint">
          Откройте приложение в Telegram для участия
        </Typography.Text>
        <div className="entry-screen__buttons">
          <Button
            className="entry-screen__button entry-screen__button--max"
            onClick={handleOpenMax}
            disabled={loading !== null}
            size="large"
          >
            {loading === 'max' ? 'Открываю...' : 'Открыть в MAX'}
          </Button>
          <Button
            className="entry-screen__button entry-screen__button--telegram"
            onClick={handleOpenTelegram}
            disabled={loading !== null}
            size="large"
          >
            {loading === 'telegram' ? 'Открываю...' : 'Открыть в Telegram'}
          </Button>
        </div>
      </div>
    </div>
  )
}
