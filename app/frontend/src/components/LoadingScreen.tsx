import { useEffect, useRef, useState } from 'react'

const LOADING_TIMEOUT_MS = 30_000

export function LoadingScreen({ timeout = LOADING_TIMEOUT_MS }: { timeout?: number }) {
  const [timedOut, setTimedOut] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), timeout)
    return () => clearTimeout(timer)
  }, [timeout])

  if (timedOut) {
    return (
      <div className="loading-screen loading-screen--timeout">
        <p className="loading-screen__text">Не удалось загрузить приложение</p>
        <p className="loading-screen__subtext">Проверьте подключение к интернету и обновите страницу</p>
      </div>
    )
  }

  return (
    <div className="loading-screen">
      <div className="loading-screen__spinner" />
      <p className="loading-screen__text">Загрузка...</p>
      <p className="loading-screen__subtext">Подготовка приложения</p>
    </div>
  )
}
