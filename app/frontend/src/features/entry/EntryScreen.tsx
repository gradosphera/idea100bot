import { useState } from 'react'
import { Button, Typography } from '@maxhub/max-ui'
import { detectPlatform } from '../../platform/platformBridge'
import { haptic } from '../../platform/platformBridge'

export function EntryScreen() {
  const [loading, setLoading] = useState(false)
  const platform = detectPlatform()

  const handleOpen = () => {
    setLoading(true)
    haptic.impact('light')
    // Пытаемся открыть мессенджер
    if (platform === 'telegram') {
      window.Telegram?.WebApp?.openLink?.('https://t.me/idea100app', false)
    } else if (platform === 'max') {
      window.WebApp?.openLink?.('https://max.ru/id2703102708_4_bot', false)
    } else {
      window.open('https://t.me/idea100app', '_blank')
    }
    setLoading(false)
  }

  return (
    <div className="entry-screen">
      <div className="entry-screen__content">
        <Typography.Title className="entry-screen__title">Идеи 100-летия</Typography.Title>
        <Typography.Label className="entry-screen__subtitle">Градосфера</Typography.Label>
        <Typography.Text className="entry-screen__hint">
          Откройте приложение в {platform === 'max' ? 'MAX' : 'Telegram'} для участия
        </Typography.Text>
        <Button
          className="entry-screen__button"
          onClick={handleOpen}
          disabled={loading}
          size="large"
        >
          {loading ? 'Открываю...' : `Открыть в ${platform === 'max' ? 'MAX' : 'Telegram'}`}
        </Button>
      </div>
    </div>
  )
}
