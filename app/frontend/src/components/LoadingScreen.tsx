import { useEffect, useRef, useState } from 'react'

const LOADING_TIMEOUT_MS = 30_000

interface LogEntry {
  time: string
  level: 'info' | 'warn' | 'error' | 'step'
  message: string
}

export function LoadingScreen({
  timeout = LOADING_TIMEOUT_MS,
  onLog,
}: {
  timeout?: number
  onLog?: (entry: LogEntry) => void
}) {
  const [timedOut, setTimedOut] = useState(false)
  const [logEntries, setLogEntries] = useState<LogEntry[]>([])
  const terminalRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), timeout)
    return () => clearTimeout(timer)
  }, [timeout])

  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight
    }
  }, [logEntries])

  const renderTerminal = () => {
    if (logEntries.length === 0) return null

    return (
      <div className="loading-screen__terminal" ref={terminalRef}>
        {logEntries.map((entry, i) => (
          <div
            key={i}
            className={`terminal-entry terminal-entry--${entry.level}`}
          >
            <span className="terminal-time">[{entry.time}]</span>
            {entry.level === 'step' && (
              <span className="terminal-prefix">▶ </span>
            )}
            <span className="terminal-message">{entry.message}</span>
          </div>
        ))}
      </div>
    )
  }

  if (timedOut) {
    return (
      <div className="loading-screen loading-screen--timeout">
        <p className="loading-screen__text">Не удалось загрузить приложение</p>
        <p className="loading-screen__subtext">
          Проверьте подключение к интернету и обновите страницу
        </p>
        {renderTerminal()}
      </div>
    )
  }

  return (
    <div className="loading-screen">
      <div className="loading-screen__spinner" />
      <p className="loading-screen__text">Загрузка...</p>
      <p className="loading-screen__subtext">Подготовка приложения</p>
      {renderTerminal()}
    </div>
  )
}
