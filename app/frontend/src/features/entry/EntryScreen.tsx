import { useState } from 'react'

export function EntryScreen() {
  const [loading, setLoading] = useState(false)

  return (
    <div className="entry-screen">
      <div className="entry-screen__content">
        <h1 className="entry-screen__title">Идеи 100-летия</h1>
        <p className="entry-screen__subtitle">Градосфера</p>
        <p className="entry-screen__hint">
          Откройте приложение в Telegram или MAX для участия
        </p>
        <button
          className="entry-screen__button"
          onClick={() => {
            setLoading(true)
            // Пытаемся открыть Telegram
            window.open('https://t.me/', '_blank')
            setLoading(false)
          }}
          disabled={loading}
          type="button"
        >
          {loading ? 'Открываю...' : 'Открыть в Telegram'}
        </button>
      </div>
    </div>
  )
}
